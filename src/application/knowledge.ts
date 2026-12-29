import { randomUUID } from "node:crypto";
import { ruleSchema, sourceSchema, type Decision } from "../domain/rules.js";
import type { Mission } from "../domain/intent.js";
import type { Receipt } from "../ports/store.js";
import { digest, Missions, type Head } from "./missions.js";

export class Knowledge {
  constructor(readonly missions: Missions) {}

  private records(id: string) {
    return this.missions.store.decisions(this.missions.scope, id);
  }

  private candidate(ref: Receipt) {
    const d = this.records(ref.id).find(item => item.id === ref.decision && item.mission === ref.id);
    if (!d || d.status !== "candidate") throw Error("STALE_CANDIDATE");
    return d;
  }

  private approval(ref: Head, d: Decision) {
    return digest([this.missions.scope, ref.id, ref.head, d.id, d.source, d.revision, d.rule, this.missions.confirmed(ref.id)]);
  }

  view(id: string) {
    const mission = this.missions.inspect(id);
    const decisions = this.records(id);
    const rules = decisions.filter(d => d.status === "confirmed");
    const candidates = decisions.filter(d => d.status === "candidate")
      .map(d => ({ ...d, digest: this.approval(mission, d) }));
    const sources = this.missions.store.sources(id);
    return { mission, decisions, candidates, sources, rules };
  }

  capture(ref: Head, input: unknown, candidate?: unknown, request: string = randomUUID()) {
    const parsed = sourceSchema.parse(input);
    return this.missions.change(ref, request, ["capture", parsed, candidate], m => {
      const source = { ...parsed, id: randomUUID(), mission: m.id, revision: 1 };
      this.missions.store.addSource(source);
      if (candidate === undefined) return { source: source.id };
      return this.addCandidate(m, source.id, candidate);
    });
  }

  addCandidate(m: Mission, source: string, input: unknown) {
    const evidence = this.missions.store.sources(m.id).find(s => s.id === source);
    if (!evidence || evidence.restricted || !["prompt", "correction", "history"].includes(evidence.origin)) {
      throw Error("UNAUTHORIZED_SOURCE");
    }
    const rule = ruleSchema.parse(input);
    const decision: Decision = {
      id: randomUUID(), source, mission: m.id, revision: 1, rule, status: "candidate",
      actor: this.missions.scope.owner, recorded: new Date().toISOString(), effective: null, revoked: null,
    };
    this.missions.store.putDecision(decision);
    return { source, decision: decision.id, digest: this.approval({ id: m.id, head: m.head + 1 }, decision) };
  }

  edit(ref: Receipt, input: unknown, request: string = randomUUID()) {
    return this.missions.change(ref, request, ["edit", ref.decision, input], m => {
      const d = this.candidate(ref);
      const rule = ruleSchema.parse(input);
      const next = { ...d, rule, revision: d.revision + 1 };
      this.missions.store.putDecision(next);
      return { source: d.source, decision: d.id, digest: this.approval({ id: m.id, head: m.head + 1 }, next) };
    });
  }

  private revise(m: Mission) {
    const prior = m.versions.at(-1);
    if (prior) m.versions.push({
      ...prior, parent: prior.revision, revision: prior.revision + 1,
      confirmedAt: new Date().toISOString(), decisions: this.missions.confirmed(m.id),
    });
  }

  decide(ref: Receipt, approval: string, scope: string, request: string = randomUUID()) {
    return this.missions.change(ref, request, ["decide", ref.decision, approval, scope], m => {
      const d = this.candidate(ref);
      if (scope !== d.rule.scope) throw Error("SCOPE_MISMATCH");
      if (this.approval(ref, d) !== approval) throw Error("STALE_APPROVAL");
      this.missions.store.putDecision({ ...d, status: "confirmed", revision: d.revision + 1,
        effective: new Date().toISOString() });
      this.revise(m);
    });
  }
}
