import { randomUUID } from "node:crypto";
import { method, verdict, type Evidence, type Result } from "../domain/verification.js";
import { digest } from "./missions.js";
import type { Knowledge } from "./knowledge.js";

type Approve = (action: string, details: unknown) => Promise<void>;
type Runner = (root: string, file: string) => Promise<Result>;

export function assess(k: Knowledge, id: string) {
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
      return { ...c, check, artifact, status: verdict(current.map(e => e.outcome)), evidence: current.map(e => e.id) };
    });
    return { mission: id, head: mission.head, intentRevision: mission.active?.revision ?? 0,
      enabled: !!instruction && !mission.proposal, mandate, criteria, evidence };
  });
}

export class Verification {
  constructor(private k: Knowledge, private run: Runner) {}

  inspect(id: string) { return assess(this.k, id); }

  private target(id: string, criterion: string) {
    const { enabled, head, intentRevision, mandate, criteria } = this.inspect(id);
    if (!enabled) throw Error("NO_ACTIVE_MANDATE");
    const item = criteria.find(c => c.id === criterion);
    if (!item) throw Error("UNKNOWN_CRITERION");
    return { mission: id, head, intentRevision, mandate, item, ...this.k.missions.scope };
  }

  async check(id: string, criterion: string, approve: Approve) {
    const target = this.target(id, criterion);
    const { check, artifact } = target.item;
    if (check.kind !== "vitest") throw Error("METHOD_MISMATCH");
    if (!artifact) throw Error("ARTIFACT_UNAVAILABLE");
    await approve("check", target);
    if (digest(target) !== digest(this.target(id, criterion))) throw Error("STALE_APPROVAL");
    const result = await this.run(target.project, check.file);
    const after = this.k.missions.measure(target.project, target.item.evidenceScope, check.file);
    return this.record(target, "vitest", after === artifact ? result :
      { outcome: "unavailable", reason: "artifact-changed" });
  }

  async judge(id: string, criterion: string, outcome: string, approve: Approve) {
    if (outcome !== "pass" && outcome !== "fail") throw Error("INVALID_JUDGMENT");
    const target = this.target(id, criterion);
    if (target.item.check.kind !== "human") throw Error("METHOD_MISMATCH");
    if (!target.item.artifact) throw Error("ARTIFACT_UNAVAILABLE");
    await approve("judge " + outcome, target);
    return this.record(target, "human", { outcome, reason: "operator-judgment" });
  }

  private record(target: ReturnType<Verification["target"]>, source: Evidence["source"], result: Result) {
    const { mission, intentRevision, mandate, item, owner } = target;
    const entry: Evidence = { ...result, id: randomUUID(), mission, intentRevision, mandate, source,
      criterion: item.id!, revision: item.revision!, method: item.method, evidenceScope: item.evidenceScope,
      artifact: item.artifact, actor: owner, recorded: new Date().toISOString() };
    const m = this.k.missions;
    m.store.write(m.scope, entry.id, ["evidence", entry], () => {
      const { head } = m.read(mission);
      if (source === "human" && digest(target) !== digest(this.target(mission, entry.criterion))) {
        throw Error("STALE_APPROVAL");
      }
      m.store.attach(entry);
      return { id: mission, head };
    });
    return entry;
  }
}
