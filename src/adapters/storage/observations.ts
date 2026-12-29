import type Database from "better-sqlite3";
import type { ObservationLog } from "../../ports/observations.js";
import type { Observation } from "../../application/observations.js";

export class SqliteObservations implements ObservationLog {
  constructor(private db: Database.Database) {}

  atomic<T>(write: () => T) { return this.db.transaction(write).immediate(); }

  known(mission: string, producer: string, event: string) {
    const row = this.db.prepare("SELECT data FROM observations WHERE mission=? AND producer=? AND event=?")
      .pluck().get(mission, producer, event) as string | undefined;
    return row ? JSON.parse(row) as Observation : undefined;
  }

  insert(item: Observation) {
    this.db.prepare("INSERT INTO observations(id,mission,producer,event,data) VALUES(?,?,?,?,?)")
      .run(item.id, item.mission, item.producerId, item.eventId ?? null, JSON.stringify(item));
  }

  list(mission: string) {
    const rows = this.db.prepare("SELECT data FROM observations WHERE mission=? ORDER BY rowid")
      .pluck().all(mission) as string[];
    return rows.map(row => JSON.parse(row) as Observation);
  }
}
