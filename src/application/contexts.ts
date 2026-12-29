import { randomUUID } from "node:crypto";
import type { Journal } from "../ports/journal.js";
import type { Knowledge } from "./knowledge.js";
import { digest } from "./missions.js";
import { prepare, type Prepared } from "./prepare.js";
import { compose } from "./context.js";
import { verify } from "../adapters/formats.js";

export class Contexts {
  constructor(private k: Knowledge, private journal: Journal) {}

  private current(mission: string, snapshot: string) {
    try {
      return digest(compose(this.k, mission)) === snapshot;
    } catch (error) {
      if (error instanceof Error && ["CONFLICT", "NO_ACTIVE_MANDATE"].includes(error.message)) return false;
      throw error;
    }
  }

  async save(mission: string, profile: unknown, budget: number) {
    const prepared = await prepare(this.k, mission, profile, budget);
    const id = randomUUID();
    const { rules, observation } = prepared.canonical;
    const sources = rules.map(d => d.source);
    if (observation) sources.push(observation.source);
    const body = JSON.stringify(prepared);
    const fingerprint = digest([mission, id, body]);
    return this.journal.atomic(() => {
      if (!this.current(mission, prepared.snapshot)) throw Error("STALE_REVISION");
      this.journal.insert(mission, id, body, fingerprint, sources);
      return this.read(mission, id);
    });
  }

  read(mission: string, id: string) {
    return this.k.missions.store.snapshot(() => {
      this.k.missions.read(mission);
      const { prepared: body, ...metadata } = this.journal.get(mission, id);
      if (body === null) throw Error("REMOVED");
      if (digest([mission, id, body]) !== metadata.fingerprint) throw Error("INVALID_REPRESENTATION");
      const prepared = JSON.parse(body) as Prepared;
      verify(prepared.canonical, prepared.format, prepared.payload);
      return { id, ...metadata, prepared, current: this.current(mission, prepared.snapshot) };
    });
  }
}
