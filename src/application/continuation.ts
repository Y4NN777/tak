import { compose } from "./context.js";
import { assess } from "./verification.js";
import { digest } from "./missions.js";
import type { Knowledge } from "./knowledge.js";
import type { Observations } from "./observations.js";

export function signature(view: ReturnType<typeof assess>) {
  const target = view.criteria.find(c => c.action === view.next);
  if (!target) return null;
  const last = view.evidence.find(e => e.id === target.evidence.at(-1));
  return digest([view.mandate, view.next, target.id, target.artifact, last?.reason]);
}

export function propose(k: Knowledge, observations: Observations, id: string, cause: string, style = "brief", starting?: string) {
  if (style !== "brief" && style !== "steps") throw Error("PERMISSION_REQUIRED: only tool-free advice is authorized");
  return k.missions.store.snapshot(() => {
    const events = observations.list(id);
    const stop = events.find(e => e.id === cause);
    if (stop?.kind !== "claude-result" || !stop.eventId || stop.error !== false) throw Error("STOP_REQUIRED");
    const session = stop.sessionId;
    const latest = events.filter(e => e.kind === "claude-result" && e.sessionId === session).at(-1);
    const view = assess(k, id, starting);
    if (!view.enabled) throw Error("DISABLED");
    const { context, missing } = compose(k, id, starting);
    if (stop.intentRevision !== view.intentRevision || latest !== stop ||
        stop.ruleSet !== digest(context.rules.map(d => [d.id, d.revision]))) throw Error("STALE_STOP");
    if (view.next !== "correct" && view.next !== "collect-evidence") throw Error("NO_AUTHORIZED_ACTION");
    const target = view.criteria.find(c => c.action === view.next)!;
    const last = view.evidence.find(e => e.id === target.evidence.at(-1));
    if (last?.reason === "check-started") throw Error("CHECK_PENDING");
    const task = view.next === "correct" ? "Propose a correction for the failing criterion" :
      "Explain how to collect the missing evidence without assuming a defect";
    const prompt = JSON.stringify({
      instruction: task + ". Preserve verified work and all constraints. No tools or writes. " +
        (style === "steps" ? "Give numbered steps." : "Be concise."),
      target: target.id, condition: target.condition, context,
    });
    if (Buffer.byteLength(prompt) > 65536) throw Error("INSUFFICIENT_CONTEXT");
    return { id, cause, event: stop.eventId, ruleSet: stop.ruleSet, session, head: view.head, revision: view.intentRevision, mandate: view.mandate,
      checkpoint: { cursor: events.at(-1)?.id ?? null, promptDigest: digest(prompt),
        criteria: view.criteria.map(({ id, status, artifact, evidence }) => ({ id: id!, status, artifact, evidence })) },
      assessment: view.fingerprint, missing, target: target.id!, action: view.next, prompt, style,
      signature: signature(view)! };
  });
}
