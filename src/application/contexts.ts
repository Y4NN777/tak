import { z } from "zod";
import { text } from "../domain/intent.js";
import type { Send } from "../ports/provider.js";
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
      if (error instanceof Error && ["CONFLICT", "NO_ACTIVE_MANDATE", "UNRESOLVED_TURN"].includes(error.message)) return false;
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

  // Called only by the trusted operator after approval of this exact record.
  async deliver(mission: string, id: string, approval: string, recipient: string, send: Send) {
    const packet = this.journal.atomic(() => {
      const { prepared, current, fingerprint } = this.read(mission, id);
      if (approval !== fingerprint || prepared.profile.recipient !== recipient) throw Error("UNAUTHORIZED");
      if (!current) throw Error("STALE_REVISION");
      this.journal.reserve(id);
      return { fingerprint, payload: prepared.payload, format: prepared.format };
    });

    // A crash or transport failure after reservation leaves an unknown outcome.
    // Never keep a transaction across inference or retry a reserved context.
    const result = await send(packet);
    const receipt = z.object({ receipt: z.literal(packet.fingerprint) }).safeParse(result);
    if (!receipt.success) return { delivery: "unknown" as const };
    this.journal.acknowledge(id, packet.fingerprint);
    const response = z.strictObject({ receipt: z.string(), proposal: text }).safeParse(result);
    if (!response.success) throw Error("INVALID_PROPOSAL");
    if (!this.read(mission, id).current) throw Error("STALE_REVISION");
    return { delivery: "delivered" as const, candidate: response.data.proposal, authorized: false };
  }

  read(mission: string, id: string) {
    return this.k.missions.store.snapshot(() => {
      this.k.missions.read(mission);
      const { prepared: body, ...metadata } = this.journal.get(mission, id);
      if (body === null) throw Error("REMOVED");
      if (metadata.delivery === "delivered"
        ? metadata.receipt !== metadata.fingerprint || !metadata.acknowledged
        : metadata.receipt !== null || metadata.acknowledged !== null) throw Error("INVALID_RECEIPT");
      if (digest([mission, id, body]) !== metadata.fingerprint) throw Error("INVALID_REPRESENTATION");
      const prepared = JSON.parse(body) as Prepared;
      verify(prepared.canonical, prepared.format, prepared.payload);
      return { id, ...metadata, prepared, current: this.current(mission, prepared.snapshot) };
    });
  }
}
