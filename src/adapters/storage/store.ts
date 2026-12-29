import type { Evidence } from "../../domain/verification.js";
import type { Decision, Source } from "../../domain/rules.js";
import type Database from "better-sqlite3";
import { createHash } from "node:crypto";
import type { Boundary, Receipt, Store } from "../../ports/store.js";

export class SqliteStore implements Store {
  constructor(private readonly db: Database.Database) {
    db.pragma("busy_timeout = 1500");
    db.pragma("secure_delete = ON");
  }

  snapshot<T>(read: () => T): T {
    return this.db.inTransaction ? read() : this.db.transaction(read).deferred();
  }

  load({ owner, project }: Boundary, id: string): unknown {
    const row = this.db.prepare("SELECT state FROM missions WHERE owner=? AND project=? AND id=?")
      .get(owner, project, id) as { state: string } | undefined;
    if (!row) throw Error("UNAUTHORIZED");
    return JSON.parse(row.state);
  }

  save({ owner, project }: Boundary, id: string, state: object) {
    if (!this.db.inTransaction) throw Error("TRANSACTION_REQUIRED");
    const result = this.db.prepare(`
      INSERT INTO missions(id,owner,project,state) VALUES(?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET state=excluded.state
      WHERE owner=excluded.owner AND project=excluded.project
    `).run(id, owner, project, JSON.stringify(state));
    if (!result.changes) throw Error("UNAUTHORIZED");
  }

  evidence(mission: string) {
    const rows = this.db.prepare("SELECT data FROM evidence WHERE mission=? ORDER BY rowid").pluck().all(mission) as string[];
    return rows.map(row => JSON.parse(row) as Evidence);
  }

  attach(item: Evidence) {
    if (!this.db.inTransaction) throw Error("TRANSACTION_REQUIRED");
    this.db.prepare("INSERT INTO evidence(id,mission,data) VALUES(?,?,?)").run(item.id, item.mission, JSON.stringify(item));
  }

  finishCheck(item: Evidence) {
    if (!this.db.inTransaction) throw Error("TRANSACTION_REQUIRED");
    const update = this.db.prepare(`
      UPDATE evidence SET data=? WHERE id=? AND mission=? AND json_extract(data,'$.reason')='check-started'
    `).run(JSON.stringify(item), item.id, item.mission);
    if (!update.changes) throw Error("UNKNOWN_CHECK");
  }

  sources(mission: string): Source[] {
    const rows = this.db.prepare("SELECT * FROM sources WHERE mission=? AND content IS NOT NULL")
      .all(mission) as Array<Omit<Source, "evidence"> & { evidence: string | null }>;
    return rows.map(({ evidence, ...s }) => ({ ...s, restricted: Boolean(s.restricted),
      ...(evidence && { evidence: JSON.parse(evidence) }) }));
  }

  dependentContexts(source: string) {
    return this.db.prepare(`
      WITH RECURSIVE related(id, source) AS (
        SELECT id,source FROM decisions WHERE source=?
        UNION SELECT d.id,d.source FROM decisions d JOIN related ON d.supersedes=related.id
      )
      SELECT DISTINCT context FROM context_items i JOIN context_revisions r ON r.id=i.context
      WHERE r.prepared IS NOT NULL AND (i.source=? OR i.source IN (SELECT source FROM related))
      ORDER BY context
    `).pluck().all(source, source) as string[];
  }

  dependents(source: string) {
    return this.db.prepare(`
      WITH RECURSIVE derived(id) AS (
        SELECT id FROM decisions WHERE source=?
        UNION SELECT d.id FROM decisions d JOIN derived ON d.supersedes=derived.id
      )
      SELECT id, revision FROM decisions WHERE id IN (SELECT id FROM derived) ORDER BY id
    `).all(source) as Array<{ id: string; revision: number }>;
  }

  forget(mission: string, source: string, revision: number) {
    if (!this.db.inTransaction) throw Error("TRANSACTION_REQUIRED");
    const row = this.db.prepare("SELECT revision FROM sources WHERE mission=? AND id=?")
      .get(mission, source) as { revision: number } | undefined;
    if (!row) throw Error("UNAUTHORIZED");
    const result = this.db.prepare(`
      UPDATE sources SET content=NULL, evidence=NULL, revision=revision+1
      WHERE id=? AND revision=? AND content IS NOT NULL
    `).run(source, revision);
    if (!result.changes) throw Error("STALE_REVISION");
    this.db.prepare(`
      WITH RECURSIVE derived(id) AS (
        SELECT id FROM decisions WHERE source=?
        UNION SELECT d.id FROM decisions d JOIN derived ON d.supersedes=derived.id
      )
      DELETE FROM decisions WHERE id IN (SELECT id FROM derived)
    `).run(source);
  }

  addSource(s: Source) {
    this.db.prepare("INSERT INTO sources(id,mission,origin,content,restricted,evidence) VALUES(?,?,?,?,?,?)")
      .run(s.id, s.mission, s.origin, s.restricted ? "[restricted]" : s.content, Number(s.restricted),
        s.evidence && !s.restricted ? JSON.stringify(s.evidence) : null);
  }

  decisions({ owner, project }: Boundary, mission: string): Decision[] {
    const rows = this.db.prepare(`
      SELECT d.id,d.source,s.revision AS sourceRevision,d.revision,d.status,d.actor,d.recorded,d.effective,d.revoked,d.rule,s.mission
      FROM decisions d JOIN sources s ON s.id=d.source JOIN missions m ON m.id=s.mission
      WHERE m.owner=? AND s.content IS NOT NULL AND (m.id=? OR
        (d.status='confirmed' AND (d.scope='profile' OR (d.scope='project' AND m.project=?))))
      ORDER BY d.rowid
    `).all(owner, mission, project) as Array<Omit<Decision, "rule"> & { rule: string }>;
    return rows.map(d => ({ ...d, rule: JSON.parse(d.rule) }));
  }

  putDecision(d: Decision) {
    this.db.prepare(`
      INSERT INTO decisions(id,source,revision,scope,status,rule,supersedes,actor,recorded,effective,revoked)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET status=excluded.status, effective=excluded.effective,
        revoked=excluded.revoked, revision=excluded.revision, rule=excluded.rule,
        scope=excluded.scope, supersedes=excluded.supersedes, actor=excluded.actor
    `).run(d.id, d.source, d.revision, d.rule.scope, d.status, JSON.stringify(d.rule),
      d.rule.supersedes ?? null, d.actor, d.recorded, d.effective, d.revoked);
  }

  write(scope: Boundary, request: string, input: unknown, operation: () => Receipt): Receipt {
    const fingerprint = createHash("sha256").update(JSON.stringify([scope, input])).digest("hex");
    return this.db.transaction(() => {
      const prior = this.db.prepare("SELECT fingerprint,result FROM command_receipts WHERE owner=? AND request=?")
        .get(scope.owner, request) as { fingerprint: string; result: string } | undefined;
      if (prior) {
        if (prior.fingerprint !== fingerprint) throw Error("CONFLICT");
        return JSON.parse(prior.result) as Receipt;
      }
      const receipt = operation();
      this.db.prepare("INSERT INTO command_receipts(owner,request,fingerprint,mission,result) VALUES(?,?,?,?,?)")
        .run(scope.owner, request, fingerprint, receipt.id, JSON.stringify(receipt));
      return receipt;
    }).immediate();
  }
}
