import type Database from "better-sqlite3";
import type { Journal } from "../../ports/journal.js";

export class SqliteJournal implements Journal {
  constructor(private readonly db: Database.Database) {}

  atomic<T>(write: () => T) {
    return this.db.transaction(write).immediate();
  }

  insert(mission: string, id: string, prepared: string, fingerprint: string, sources: string[]) {
    this.db.prepare("INSERT INTO context_revisions(id,mission,prepared,fingerprint) VALUES(?,?,?,?)")
      .run(id, mission, prepared, fingerprint);
    const link = this.db.prepare("INSERT INTO context_items(context,source) VALUES(?,?)");
    for (const source of new Set(sources)) link.run(id, source);
  }

  reserve(id: string) {
    const result = this.db.prepare("INSERT OR IGNORE INTO context_delivery(context,status) VALUES(?,'unknown')").run(id);
    if (!result.changes) throw Error("ALREADY_ATTEMPTED");
  }

  acknowledge(id: string, fingerprint: string) {
    const result = this.db.prepare(`
      UPDATE context_delivery SET status='delivered', acknowledged_digest=?, acknowledged=CURRENT_TIMESTAMP
      WHERE context=? AND status='unknown'
    `).run(fingerprint, id);
    if (!result.changes) throw Error("INVALID_RECEIPT");
  }

  get(mission: string, id: string) {
    const row = this.db.prepare(`
      SELECT prepared, fingerprint, created, coalesce(status,'not-sent') AS delivery,
        acknowledged, acknowledged_digest AS receipt
      FROM context_revisions LEFT JOIN context_delivery ON context=id
      WHERE mission=? AND id=?
    `).get(mission, id) as ReturnType<Journal["get"]> | undefined;
    if (!row) throw Error("UNAUTHORIZED");
    return row;
  }
}
