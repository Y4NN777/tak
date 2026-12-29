import { randomUUID } from "node:crypto";
import { method, verdict, type Evidence, type Result, type Completion } from "../domain/verification.js";
import { digest } from "./missions.js";
import type { Knowledge } from "./knowledge.js";

type Approve = (action: string, details: unknown) => Promise<void>;
type Runner = (root: string, file: string) => Promise<Result>;

export function assess(k: Knowledge, id: string, starting?: string) {
  const m = k.missions;
  return m.store.snapshot(() => {
    const { mission, instruction } = k.view(id);
    const evidence = m.store.evidence(id);
    const mandate = digest([m.scope, id, mission.active, instruction?.rules.map(d => [d.id, d.revision])]);
    const artifacts = new Map<string, string | null>();
    const criteria = (mission.active?.goal.criteria ?? []).map(c => {
      const check = method(c.method);
      const file = check.kind === "vitest" ? check.file : undefined;
      const key = JSON.stringify([c.evidenceScope, file]);
      if (!artifacts.has(key)) artifacts.set(key, check.kind === "unsupported" ? null :
        m.measure(m.scope.project, c.evidenceScope, file));
      const artifact = artifacts.get(key) ?? null;
      const current = evidence.filter(e => artifact && e.artifact === artifact && e.mandate === mandate &&
        e.criterion === c.id && e.revision === c.revision && e.source === check.kind && e.method === c.method);
      const status = verdict(current.map(e => e.outcome));
      const action = status === "satisfied" ? "preserve" : status === "contested" ? "investigate" :
        status === "failed" ? "correct" : check.kind === "human" ? "request-judgment" :
        check.kind === "unsupported" ? "define-method" : "collect-evidence";
      return { ...c, check, artifact, status, action, evidence: current.map(e => e.id) };
    });
    const enabled = !!instruction && !mission.proposal;
    const history = mission.completions ?? [];
    const latest = history.at(-1);
    const fingerprint = digest([mandate, criteria, enabled]);
    const unresolved = mission.attempts?.some(a => a.status === "unknown" && a.operation !== starting) ?? false;
    const completion = enabled && !unresolved && latest?.fingerprint === fingerprint ? latest : null;
    const order = ["investigate", "correct", "define-method", "collect-evidence", "request-judgment"];
    const next = !enabled || completion ? null : unresolved ? "reconcile" : order.find(action => criteria.some(c => c.action === action)) ?? "complete";
    return { next, unresolved, mission: id, head: mission.head, intentRevision: mission.active?.revision ?? 0,
      enabled, mandate, criteria, evidence, history, completion, fingerprint };
  });
}

export function supportingEvidence(view: ReturnType<typeof assess>) {
  const current = new Set(view.criteria.filter(c => c.status === "satisfied").flatMap(c => c.evidence));
  return new Set(view.evidence.filter(e => current.has(e.id) && e.outcome === "pass").map(e => e.id));
}

export class Verification {
  constructor(private k: Knowledge, private run: Runner) {}

  inspect(id: string) { return assess(this.k, id); }

  complete(id: string, expected: string, repair?:{operation:string;head:number}): Completion {
    const m = this.k.missions;
    const { head } = m.read(id);
    const receipt = randomUUID();
    m.change({ id, head }, receipt, ["complete", expected], state => {
      // BEGIN IMMEDIATE serializes this assessment with every evidence writer.
      const current = this.inspect(id);
      if (current.unresolved) throw Error("UNRESOLVED_TURN");
      if (current.fingerprint !== expected) throw Error("STALE_REVISION");
      if (current.completion) throw Error("ALREADY_COMPLETE");
      if (!current.enabled || !current.criteria.length) throw Error("INCOMPLETE");
      const supporting = supportingEvidence(current);
      const criteria = current.criteria.map(c => {
        if (c.status !== "satisfied" || !c.artifact || !c.evidence.length) throw Error("INCOMPLETE");
        return { id: c.id!, revision: c.revision!, status: "satisfied" as const,
          artifact: c.artifact, evidence: c.evidence.filter(key => supporting.has(key)) };
      });
      if (repair) {
        const last = state.attempts?.at(-1);
        if (state.head!==repair.head || last?.operation!==repair.operation ||
            last.repair?.reason!=="verification-required" ||
            digest(last.repair.checks)!==digest(current.criteria.map(c=>c.evidence.at(-1)))) {
          throw Error("STALE_APPROVAL");
        }
        last.repair.reason = "verified";
      }
      (state.completions ??= []).push({
        id: receipt, mission: id, mandate: current.mandate, intentRevision: current.intentRevision,
        fingerprint: expected, decidedAt: new Date().toISOString(), criteria, gaps: [],
      });
    });
    const result = this.inspect(id).completion;
    if (result?.id !== receipt) throw Error("STALE_REVISION");
    return result;
  }

  private target(id: string, criterion: string) {
    const { enabled, head, intentRevision, mandate, criteria, unresolved } = this.inspect(id);
    if (unresolved) throw Error("UNRESOLVED_TURN");
    if (!enabled) throw Error("NO_ACTIVE_MANDATE");
    const item = criteria.find(c => c.id === criterion);
    if (!item) throw Error("UNKNOWN_CRITERION");
    return { mission: id, head, intentRevision, mandate, item, ...this.k.missions.scope };
  }

  async check(id: string, criterion: string, approve: Approve, operation?:string) {
    const target = this.target(id, criterion);
    const { check, artifact } = target.item;
    if (check.kind !== "vitest") throw Error("METHOD_MISMATCH");
    if (!artifact) throw Error("ARTIFACT_UNAVAILABLE");
    await approve("check", target);
    const pending = this.record(target, "vitest", { outcome: "unavailable", reason: "check-started" },operation);
    // A durable unknown result prevents closure even across a process crash.
    let result: Result;
    try {
      result = await this.run(target.project, check.file);
    } catch {
      result = { outcome: "unavailable", reason: "runner-error" };
    }
    const m = this.k.missions;
    const after = m.measure(target.project, target.item.evidenceScope, check.file);
    const entry: Evidence = { ...pending, ...result, recorded: new Date().toISOString() };
    if (after !== artifact) {
      entry.outcome = "unavailable";
      entry.reason = "artifact-changed";
    }
    m.store.write(m.scope, randomUUID(), ["finish", entry], () => {
      const { head } = m.read(id);
      m.store.finishCheck(entry);
      return { id, head };
    });
    return entry;
  }

  async judge(id: string, criterion: string, outcome: string, approve: Approve) {
    if (outcome !== "pass" && outcome !== "fail") throw Error("INVALID_JUDGMENT");
    const target = this.target(id, criterion);
    if (target.item.check.kind !== "human") throw Error("METHOD_MISMATCH");
    if (!target.item.artifact) throw Error("ARTIFACT_UNAVAILABLE");
    await approve("judge " + outcome, target);
    return this.record(target, "human", { outcome, reason: "operator-judgment" });
  }

  private record(target: ReturnType<Verification["target"]>, source: Evidence["source"], result: Result, operation?:string) {
    const { mission, intentRevision, mandate, item, owner } = target;
    const entry: Evidence = { ...result, id: randomUUID(), mission, intentRevision, mandate, source,
      criterion: item.id!, revision: item.revision!, method: item.method, evidenceScope: item.evidenceScope,
      artifact: item.artifact, actor: owner, recorded: new Date().toISOString() };
    const m = this.k.missions;
    m.store.write(m.scope, entry.id, ["evidence", entry], () => {
      const { head } = m.read(mission);
      if (digest(target) !== digest(this.target(mission, entry.criterion))) {
        throw Error("STALE_APPROVAL");
      }
      if (source === "vitest") {
        const latest = m.store.evidence(mission).find(e => e.id === item.evidence.at(-1));
        if (latest?.reason === "check-started" && Date.now() - Date.parse(latest.recorded) < 95_000) {
          throw Error("CHECK_RUNNING");
        }
      }
      if (operation) {
        const state = m.read(mission);
        const attempt = state.attempts?.at(-1);
        if (attempt?.operation!==operation || !attempt.repair || attempt.status!=="finished" ||
            attempt.repair.reason!=="verification-required") throw Error("STALE_APPROVAL");
        attempt.repair.checks.push(entry.id);
        m.store.save(m.scope,mission,state);
      }
      m.store.attach(entry);
      return { id: mission, head };
    });
    return entry;
  }
}
