import type { Knowledge } from "./knowledge.js";
import type { Observations } from "./observations.js";

interface Point {
  id: string;
  kind: "intent" | "verification" | "observation" | "turn";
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
    points.sort((a, b) => a.at.localeCompare(b.at));
    return points.map(p => ({ ...p, intent: "intent-" + p.revision,
      missing: ["host-history", ...(!p.context ? ["context"] : []), ...(!p.cursor ? ["cursor"] : [])] }));
  });
}
