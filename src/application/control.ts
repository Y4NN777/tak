import { signature } from "./continuation.js";
import { usage, repairUsage } from "../domain/turn.js";
import { assess } from "./verification.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Knowledge } from "./knowledge.js";
import { digest, type Head } from "./missions.js";

export const actionSchema = z.enum(["enable", "disable", "pause", "resume", "cancel", "assisted"]);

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
        case "assisted": delete m.grant; break;
      }
      if (m.paused || m.cancelled || m.disabled || action==="assisted") {
        delete m.grant;
        const active = m.attempts?.find(a => a.status === "unknown");
        if (active) active.stopRequested ??= new Date().toISOString();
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
    const { mission, instruction, sources } = this.knowledge.view(id);
    if (mission.attempts?.some(a => a.status === "unknown")) {
      return { instruction: null, missing: [], reason: "UNRESOLVED_TURN" };
    }
    const missing = sources.filter(s => s.restricted).map(s => s.id);
    return { instruction, missing, reason: missing.length ? "RESTRICTED_SOURCES" : null };
  }

  status(id: string) {
    return this.knowledge.missions.store.snapshot(() => this.readStatus(id));
  }

  private readStatus(id: string) {
    const view = assess(this.knowledge, id);
    const { criteria, next, completion } = view;
    const { mission: m, conflicts } = this.knowledge.view(id);
    const state = m.cancelled ? "cancelled" : m.disabled ? "disabled" : m.paused ? "paused"
      : conflicts.length ? "blocked" : completion ? "verified" : m.active && !m.proposal ? "active" : "awaiting-confirmation";
    const continuation = usage(m.attempts, m.grant, signature(view));
    const latest = m.attempts?.at(-1);
    const hostStop = latest?.status === "cancelled" ? "confirmed" :
      latest?.status === "unknown" && latest.stopRequested ?
        (latest.interruptible ? "requested" : "unsupported") : "unverified";
    const pendingChecks=criteria.flatMap(c=>{
      const last=view.evidence.find(e=>e.id===c.evidence.at(-1));
      return last?.reason==="check-started" ? [{criterion:c.id!,receipt:last.id,retryAt:Date.parse(last.recorded)+95_000}] : [];
    });
    const verified = criteria.filter(c => c.status === "satisfied").length;
    return {
      id, head: m.head, state, enabled: !m.disabled && !m.cancelled, paused: !!m.paused,
      revision: m.active?.revision ?? null, criteria, completion, progress: { verified, total: criteria.length },
      next: state === "active" ? next : state === "awaiting-confirmation" ? "review-goal" : null,
      reason: state === "blocked" ? "conflicting decisions" : state === "active" ? next ?? "review-goal" : state,
      authorizedBy: m.active?.actor ?? null, hostStop, continuation, repair:repairUsage(m.attempts),
      pendingChecks,
      automaticDispatch: !pendingChecks.length && !!m.grant && m.grant.head === m.head && m.grant.mandate === view.mandate &&
        (next === "correct" || next === "collect-evidence") && state === "active" && !continuation.reason,
    };
  }
}
