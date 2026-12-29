import type { Knowledge } from "./knowledge.js";

// Operator-only snapshot. No host credentials or transport are involved.
export function compose(knowledge: Knowledge, missionId: string) {
  const { mission, instruction, decisions, conflicts, sources } = knowledge.view(missionId);
  if (conflicts.length) throw Error("CONFLICT");
  if (!instruction) throw Error("NO_ACTIVE_MANDATE");

  const { goal, rules, intent, revision } = instruction;
  const selected = new Set(rules.map(r => r.id));
  const context = {
    schemaVersion: 1,
    mission: missionId,
    intent: { id: intent, revision },
    goal: { id: mission.goalId, ...goal },
    pending: goal.criteria.map(c => ({ id: c.id, revision: c.revision, status: "unknown" })),
    rules: rules.map(({ id, revision, source, sourceRevision, rule }) =>
      ({ id, revision, source, sourceRevision, rule })),
    // Artifact observations and evidence arrive in IL-05/06.
    artifactRevision: null,
  };
  const excluded = decisions.filter(d => !selected.has(d.id)).map(d => ({
    id: d.id, reason: d.status === "confirmed" ? "superseded" : d.status,
  }));
  const missing = sources.filter(s => s.restricted).map(s => s.id);
  return { context, head: mission.head, excluded, missing };
}
