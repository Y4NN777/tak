import { assess } from "./verification.js";
import { progressSchema } from "../domain/rules.js";
import { isDeepStrictEqual } from "node:util";
import type { Knowledge } from "./knowledge.js";

// Operator-only snapshot. No host credentials or transport are involved.
export function compose(knowledge: Knowledge, missionId: string, starting?: string) {
  return knowledge.missions.store.snapshot(() => composeSnapshot(knowledge, missionId, starting));
}

function composeSnapshot(knowledge: Knowledge, missionId: string, starting?: string) {
  const { mission, instruction, decisions, conflicts, sources } = knowledge.view(missionId);
  if (conflicts.length) throw Error("CONFLICT");
  if (!instruction) throw Error("NO_ACTIVE_MANDATE");

  const { goal, rules, intent, revision } = instruction;
  const selected = new Set(rules.map(r => r.id));
  const latest = sources.find(s => s.id === mission.progressSource && !s.restricted);
  const candidate = latest ? progressSchema.parse(JSON.parse(latest.content)) : null;
  const normalize = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const summary = candidate && normalize(candidate.summary);
  const repeats = summary && mission.invalidations?.some(({ revision, index }) => {
    const claim = mission.versions[revision - 1]?.goal.assumptions[index];
    return claim && summary.includes(normalize(claim));
  });
  const progress = repeats ? null : candidate;
  const { criteria, unresolved } = assess(knowledge, missionId, starting);
  if (unresolved) throw Error("UNRESOLVED_TURN");
  const context = {
    schemaVersion: 1,
    mission: missionId,
    intent: { id: intent, revision },
    goal: { id: mission.goalId, ...goal },
    pending: criteria.filter(c => c.status !== "satisfied").map(({ id, revision, status, action }) =>
      ({ id, revision, status, action })),
    preserve: criteria.filter(c => c.status === "satisfied").map(c => c.id),
    rules: rules.map(({ id, revision, source, sourceRevision, rule }) =>
      ({ id, revision, source, sourceRevision, rule })),
    artifactRevision: progress?.revision ?? null,
    observation: latest && progress ? {
      source: latest.id, sourceRevision: latest.revision, summary: progress.summary, verified: false,
    } : null,
  };
  const excluded = decisions.filter(d => !selected.has(d.id)).map(d => ({
    id: d.id, reason: d.status === "confirmed" ? "superseded" : d.status,
  }));
  const missing = sources.filter(s => s.restricted).map(s => s.id);
  if (latest && repeats) missing.push(latest.id);
  const history = rules.map(d => ({ decision: d.id, confirmedAt: d.effective }));
  return { context, head: mission.head, excluded, missing, history };
}

// Budget only the prepared instruction. Diagnostics stay with the local operator.
export function prepareLocal(knowledge: Knowledge, id: string, budget: number) {
  if (!Number.isSafeInteger(budget) || budget < 1) throw Error("INVALID_BUDGET");
  const { context, history, ...diagnostics } = compose(knowledge, id);
  const mandatory = JSON.stringify(context);
  const requiredBytes = Buffer.byteLength(mandatory);
  if (requiredBytes > budget) throw Error("INSUFFICIENT_CONTEXT");

  const included: typeof history = [];
  const omitted: string[] = [];
  let remaining = budget - requiredBytes - Buffer.byteLength(',"history":[]');
  for (const entry of history) {
    const size = Buffer.byteLength(JSON.stringify(entry)) + (included.length ? 1 : 0);
    if (size > remaining) omitted.push(entry.decision);
    else {
      included.push(entry);
      remaining -= size;
    }
  }

  const canonical = included.length ? { ...context, history: included } : context;
  const payload = JSON.stringify(canonical);
  const bytes = Buffer.byteLength(payload);
  if (bytes > budget || !isDeepStrictEqual(JSON.parse(payload), canonical)) {
    throw Error("INVALID_REPRESENTATION");
  }
  return {
    ...diagnostics, canonical, payload, bytes, requiredBytes, omitted,
    recipient: "local-operator", format: "json", delivery: "not-sent",
  };
}
