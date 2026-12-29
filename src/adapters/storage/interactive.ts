import type Database from "better-sqlite3";
import type { Session, Sessions } from "../../ports/interactive.js";
import type { Agent } from "../../ports/native.js";
import type { Boundary } from "../../ports/store.js";

export class SqliteSessions implements Sessions {
  constructor(private db: Database.Database, private scope: Boundary) {}

  atomic<T>(fn: () => T) {
    return this.db.transaction(() => {
      this.db.prepare("DELETE FROM interactive_sessions WHERE expires <= ?").run(Date.now());
      return fn();
    }).immediate();
  }

  list() {
    const { owner,project } = this.scope;
    const rows = this.db.prepare("SELECT data FROM interactive_sessions WHERE owner=? AND project=? AND expires>?")
      .pluck().all(owner,project,Date.now()) as string[];
    return rows.map(row => JSON.parse(row) as Session);
  }

  save(item: Session) {
    const { owner,project } = this.scope;
    this.db.prepare(`INSERT INTO interactive_sessions(owner,project,agent,session,expires,mission,data)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(owner,project,agent,session) DO UPDATE SET
      expires=excluded.expires, mission=excluded.mission, data=excluded.data`)
      .run(owner,project,item.agent,item.session,item.expires,item.binding?.mission ?? null,JSON.stringify(item));
  }

  remove(agent: Agent,session: string) {
    this.db.prepare("DELETE FROM interactive_sessions WHERE owner=? AND project=? AND agent=? AND session=?")
      .run(this.scope.owner,this.scope.project,agent,session);
  }
}
