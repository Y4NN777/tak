import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Knowledge } from "./knowledge.js";
import { digest, type Head } from "./missions.js";

export const actionSchema = z.enum(["enable", "disable", "pause", "resume", "cancel"]);

export class Control {
  constructor(readonly knowledge: Knowledge) {}

  transition(ref: Head, action: z.infer<typeof actionSchema>, request: string = randomUUID()) {
    return this.knowledge.missions.change(ref, request, ["control", action], m => {
      switch (actionSchema.parse(action)) {
        case "enable": m.disabled = false; break;
        case "disable": m.disabled = true; break;
        case "pause": m.paused = true; break;
        case "resume": m.paused = false; break;
        case "cancel": m.cancelled = true; break;
      }
    });
  }

  deletion(id: string, source: string) {
    const m = this.knowledge.missions;
    return m.store.snapshot(() => {
      m.read(id);
      const item = m.store.sources(id).find(s => s.id === source);
      if (!item) throw Error("UNAUTHORIZED");
      const affected = m.store.dependents(source);
      const contexts = m.store.dependentContexts(source);
      return { source: item, count: affected.length, contextCount: contexts.length,
        approval: digest([m.scope, id, item, affected, contexts]) };
    });
  }

  forget(id: string, source: string, approval: string, request: string = randomUUID()) {
    const m = this.knowledge.missions;
    return m.store.write(m.scope, request, ["forget", id, source, approval], () => {
      const mission = m.read(id);
      const current = this.deletion(id, source);
      if (current.approval !== approval) throw Error("STALE_APPROVAL");
      m.store.forget(id, source, current.source.revision);
      mission.head++;
      m.store.save(m.scope, id, mission);
      return { id, head: mission.head };
    });
  }

  payload(id: string, recipient: "local" | "external") {
    if (recipient !== "local") {
      this.knowledge.missions.read(id);
      return { instruction: null, missing: [], reason: "TRANSMISSION_DISABLED" };
    }
    const { instruction, sources } = this.knowledge.view(id);
    const missing = sources.filter(s => s.restricted).map(s => s.id);
    return { instruction, missing, reason: missing.length ? "RESTRICTED_SOURCES" : null };
  }

  status(id: string) {
    const { mission: m, conflicts } = this.knowledge.view(id);
    const state = m.cancelled ? "cancelled" : m.disabled ? "disabled" : m.paused ? "paused"
      : conflicts.length ? "blocked" : m.active ? "active" : "awaiting-confirmation";
    const criteria = m.active?.goal.criteria.map(c => ({ ...c, status: "unknown", evidence: [] })) ?? [];
    return {
      id, head: m.head, state, enabled: !m.disabled && !m.cancelled, paused: !!m.paused,
      revision: m.active?.revision ?? null, criteria, progress: { verified: 0, total: criteria.length },
      next: state === "active" ? "collect-evidence" : state === "awaiting-confirmation" ? "review-goal" : null,
      reason: state === "blocked" ? "conflicting decisions" : state === "active" ? "no verification yet" : state,
      authorizedBy: m.active?.actor ?? null, hostStop: "unverified", automaticDispatch: false,
    };
  }
}
