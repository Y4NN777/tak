import type Database from "better-sqlite3";
import { createHash } from "node:crypto";
import type { Boundary, Receipt, Store } from "../../ports/store.js";

export class SqliteStore implements Store {
  constructor(private readonly db: Database.Database) {
    db.pragma("busy_timeout = 1500");
    db.pragma("secure_delete = ON");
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
