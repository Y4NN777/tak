import { compose } from "./context.js";
import { randomUUID } from "node:crypto";
import { digest } from "./missions.js";
import { assess } from "./verification.js";
import type { Knowledge } from "./knowledge.js";
import type { Observations } from "./observations.js";

interface Point {
  id: string;
  kind: "intent" | "verification" | "observation" | "turn" | "recovery";
  parent?: string;
  revision: number;
  at: string;
  context?: string;
  cursor?: string;
  outcome?: string;
  artifact?: string | null;
}

export function timeline(k: Knowledge, log: Observations, id: string) {
  const service = k.missions;
  return service.store.snapshot(() => {
    const m = service.read(id);
    const points: Point[] = [];
    for (const v of m.versions) points.push({ id: "intent-" + v.revision,
      kind: "intent", revision: v.revision, at: v.confirmedAt });
    for (const o of log.list(id)) points.push({ id: o.id, kind: "observation", at: o.receivedAt,
      revision: o.intentRevision, cursor: o.id, ...(o.contextId && { context: o.contextId }) });
    for (const e of service.store.evidence(id)) points.push({ id: e.id, kind: "verification",
      revision: e.intentRevision, at: e.recorded, outcome: e.outcome, artifact: e.artifact });
    for (const a of m.attempts ?? []) points.push({ id: a.operation, kind: "turn", at: a.ended ?? a.reserved,
      revision: a.revision, outcome: a.status, cursor: a.checkpoint?.cursor ?? a.cause,
      ...(a.checkpoint && { context: a.checkpoint.promptDigest }) });
    for (const r of m.recoveries ?? []) points.push({ ...r, kind: "recovery" });
    points.sort((a, b) => a.at.localeCompare(b.at));
    return points.map(p => ({ ...p, intent: "intent-" + p.revision,
      missing: ["host-history", ...(!p.context ? ["context"] : []), ...(!p.cursor ? ["cursor"] : [])] }));
  });
}

type Approve = (action: string, details: unknown) => Promise<void>;

export async function invalidate(k: Knowledge, id: string, index: number, evidence: string, approve: Approve) {
  const service = k.missions;
  const review = () => service.store.snapshot(() => {
    const view = assess(k, id);
    const version = service.inspect(id).active;
    if (!view.enabled || view.unresolved || !version) throw Error("RECOVERY_BLOCKED");
    const item = view.criteria.find(c => c.status === "failed" && c.evidence.includes(evidence));
    const check = view.evidence.find(e => e.id === evidence && e.outcome === "fail" && e.source === "vitest");
    if (!item || !check) throw Error("CURRENT_NEGATIVE_REQUIRED");
    const assumption = version.goal.assumptions[index];
    if (!Number.isSafeInteger(index) || !assumption) throw Error("UNKNOWN_ASSUMPTION");
    const assumptions = version.goal.assumptions.filter(a => a !== assumption);
    return { id, head: view.head, assessment: view.fingerprint, assumption, index, check,
      revision: version.revision, goal: { ...version.goal, assumptions }, scope: service.scope };
  });
  const plan = review();
  const expected = digest(plan);
  await approve("invalidate", plan);
  return service.change(plan, randomUUID(), ["invalidate", expected], m => {
    const current = review();
    if (digest(current) !== expected) throw Error("STALE_APPROVAL");
    const { revision, goal } = current;
    (m.invalidations ??= []).push({ revision, index, evidence });
    m.versions.push({ revision: revision + 1, parent: revision, goal,
      actor: service.scope.owner, confirmedAt: new Date().toISOString(), decisions: service.confirmed(id) });
    delete m.grant;
    delete m.progressSource;
  });
}

export function recover(k: Knowledge, log: Observations, id: string, selected?: string) {
  return k.missions.store.snapshot(() => {
    const m = k.missions.read(id);
    const view = assess(k, id);
    if (!view.enabled || view.unresolved || view.completion) throw Error("RECOVERY_BLOCKED");
    const points = timeline(k, log, id);
    const invalid = m.invalidations?.at(-1);
    const retired = invalid && m.versions[invalid.revision - 1]?.goal.assumptions[invalid.index];
    const safe = points.filter(p => !retired ||
      !m.versions[p.revision - 1]?.goal.assumptions.includes(retired));
    const point = selected ? points.find(p => p.id === selected) :
      safe.filter(p => p.outcome === "pass" && (!invalid || p.revision < invalid.revision)).at(-1)
        ?? safe.filter(p => p.kind === "intent").at(-1);
    if (!point) throw Error("UNKNOWN_POINT");
    const { context, missing } = compose(k, id);
    const target = view.criteria.find(c => c.action === view.next);
    const last = view.evidence.find(e => e.id === target?.evidence.at(-1));
    const dependency = last && ["missing-dependency", "missing-runner", "missing-runner-or-report"].includes(last.reason);
    const reconstruct = invalid && view.next === "collect-evidence" && !last;
    const action = dependency ? "restore-dependency" : reconstruct ? "reconstruct" : view.next;
    const reason = reconstruct ? "Retired assumption after " + invalid.evidence :
      last ? last.reason + " " + last.id : "Current assessment " + view.fingerprint;
    // Carry only references that still support the current artifact and mandate.
    const reusable = new Set(view.criteria.filter(c => c.status === "satisfied").flatMap(c => c.evidence));
    const retained = points.slice(points.indexOf(point)).filter(p => reusable.has(p.id)).map(p => p.id);
    return { id, head: m.head, point, action, reason, context, retained,
      missing: [...point.missing, ...missing], assessment: view.fingerprint,
      dispatched: false, workspaceRestored: false };
  });
}

export async function recordRecovery(k: Knowledge, log: Observations, id: string, point: string, approve: Approve) {
  const service = k.missions;
  const plan = recover(k, log, id, point);
  const expected = digest(plan);
  await approve("rebuild", { ...plan, scope: service.scope, revokeAutomatic: true });
  const revision = randomUUID();
  const receipt = service.change(plan, revision, ["rebuild", point, expected], m => {
    const current = recover(k, log, id, point);
    if (digest(current) !== expected) throw Error("STALE_APPROVAL");
    (m.recoveries ??= []).push({ id: revision, parent: point, revision: current.context.intent.revision,
      at: new Date().toISOString(), actor: service.scope.owner, context: digest(current.context),
      assessment: current.assessment, retained: current.retained });
    delete m.grant;
  });
  return { ...receipt, revision, context: plan.context, dispatched: false };
}
