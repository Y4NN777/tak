import { digest } from "./missions.js";
import { resolve } from "../domain/rules.js";
import type { Knowledge } from "./knowledge.js";
import type { Observation, Observations } from "./observations.js";

function coverage(item: Observation, events: Observation[]) {
  const gaps: string[] = [];
  if (!item.eventId) gaps.push("unknown-identity");
  if (item.sequence !== undefined && item.sequence > 1) {
    const prior = new Set<number>();
    for (const e of events) {
      if (e.sessionId === item.sessionId && e.producerId === item.producerId &&
          e.sequence !== undefined && e.sequence > 0 && e.sequence < item.sequence) prior.add(e.sequence);
    }
    if (prior.size !== item.sequence - 1) gaps.push("missing-predecessor");
  }
  const action = item.kind === "artifact" && item.causeId ? events.find(e =>
    e.kind === "action" && e.eventId === item.causeId && e.sessionId === item.sessionId &&
    e.intentRevision === item.intentRevision && e.attemptId === item.attemptId &&
    e.contextId === item.contextId && (item.changed.length === 1 && item.changed[0] === e.subject)) : undefined;
  if (item.kind !== "action" && !action) gaps.push("missing-action");
  if (item.kind !== "artifact") gaps.push("missing-artifact");
  if (item.kind === "artifact" && item.incomplete) gaps.push("partial-api");
  return { gaps, action: action?.id ?? null };
}

export function alignment(k: Knowledge, log: Observations, mission: string, observation: string) {
  return k.missions.store.snapshot(() => {
    const events = log.list(mission);
    const item = events.find(e => e.id === observation);
    if (!item) throw Error("UNKNOWN_OBSERVATION");
    const { instruction, decisions, conflicts } = k.view(mission);
    const { gaps, action } = coverage(item, events);
    if (!instruction) gaps.push(conflicts.length ? "conflict" : "no-active-mandate");
    else if (instruction.revision !== item.intentRevision) gaps.push("historical-intent");
    else if (item.ruleSet !== digest(instruction.rules.map(r => [r.id, r.revision]))) gaps.push("changed-rules");
    const subjects = item.kind === "artifact" ? item.changed : item.kind === "action" ? [item.subject] : [];
    const warnings = !instruction || gaps.includes("changed-rules") || instruction.revision !== item.intentRevision ? [] : subjects.flatMap(subject => {
      const { rules } = resolve(decisions, subject, new Set());
      return rules.filter(({ rule }) => rule.kind === "obligation" &&
        rule.key === "api.signature" && rule.value === "preserve").map(d => ({
        subject, decision: d.id, decisionRevision: d.revision, source: d.source, sourceRevision: d.sourceRevision,
        observation, status: item.kind === "artifact" ? "observed" : "suspected",
        correction: {
          authorized: false, goal: instruction.goal, rules: rules.map(r => ({ id: r.id, revision: r.revision, rule: r.rule })),
          instruction: item.kind === "artifact"
            ? `Restore the public signature of ${subject} only. Keep unrelated internal changes and all criteria.`
            : "Inspect the public signature before proposing a change. Keep unrelated work and all criteria.",
        },
      }));
    });
    return { observation: item, action, gaps, intercepted: false, warnings };
  });
}
