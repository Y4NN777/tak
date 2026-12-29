import { randomUUID } from "node:crypto";
import type { ObservationLog } from "../ports/observations.js";
import type { Contexts } from "./contexts.js";
import type { Knowledge } from "./knowledge.js";
import { z } from "zod";
import { claudeResponseSchema } from "../hosts/claude-code.js";
import { digest } from "./missions.js";
import { text } from "../domain/intent.js";

const lineage = {
  schemaVersion: z.literal(1), intentRevision: z.int().positive(),
  attemptId: text.optional(), causeId: text.optional(), contextId: z.uuid().optional(),
  observedAt: z.iso.datetime({ offset: true }).optional(), sequence: z.int().nonnegative().optional(),
};
const reported = { ...lineage, eventId: text.optional(), sessionId: text };
const inputSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...reported, kind: z.literal("action"), subject: text.regex(/^[$_\p{ID_Start}][$_\p{ID_Continue}]*$/u) }),
  z.strictObject({ ...reported, kind: z.literal("artifact"), path: text, revision: text,
    before: z.string().max(65536), after: z.string().max(65536) }),
  z.strictObject({ ...lineage, kind: z.literal("claude-result"),
    result: claudeResponseSchema.extend({ type: z.literal("result"), uuid: text.optional(), session_id: text }) }),
]);

export async function normalize(raw: unknown) {
  const event = inputSchema.parse(raw);
  const payloadRef = digest(event);
  if (event.kind === "claude-result") {
    const { result, ...meta } = event;
    return { ...meta, producerId: "claude-code", sessionId: result.session_id,
      eventId: result.uuid, responseDigest: digest(result.result), error: result.is_error ?? null, payloadRef } as const;
  }
  if (event.kind === "artifact") {
    const { before, after, ...meta } = event;
    const { inspectApi } = await import("../adapters/artifact.js");
    return { ...meta, producerId: "typescript", ...inspectApi(before, after), payloadRef } as const;
  }
  return { ...event, producerId: "manual", payloadRef } as const;
}

type Imported = Awaited<ReturnType<typeof normalize>>;
type Native = Omit<Extract<Imported, { kind: "claude-result" }>, "kind" | "producerId"> & {
  kind: "native-result"; producerId: "claude" | "codex";
};
type Interactive = Omit<Native, "kind" | "error" | "responseDigest"> & {
  kind:"interactive-prompt" | "interactive-stop";
  delivery?: {mode:"full"|"reference";reason:string;changed:number;omitted:number};
};
export type Observation = (Imported | Native | Interactive) & {
  id: string; mission: string; receivedAt: string; intentId: string; ruleSet: string;
};

export class Observations {
  constructor(private knowledge: Knowledge, private contexts: Contexts, private log: ObservationLog) {}

  // Called inside the same transaction as the attempt settlement.
  recordNative(item: Extract<Observation, { kind: "native-result" }>) {
    if (!item.eventId || this.log.known(item.mission, item.producerId, item.eventId)) throw Error("EVENT_COLLISION");
    this.log.insert(item);
  }

  list(id: string) {
    this.knowledge.missions.read(id);
    return this.log.list(id);
  }

  async append(id: string, input: unknown) {
    this.knowledge.missions.read(id);
    const event = await normalize(input);
    return this.log.atomic(() => {
      const m = this.knowledge.missions.read(id);
      if (!m.sessions?.includes(event.sessionId)) throw Error("UNLINKED_SESSION");
      if (!m.versions.some(v => v.revision === event.intentRevision)) throw Error("UNKNOWN_INTENT");
      if (event.eventId) {
        const prior = this.log.known(id, event.producerId, event.eventId);
        if (prior) {
          if (prior.payloadRef !== event.payloadRef) throw Error("EVENT_COLLISION");
          return prior;
        }
      }
      const turn = event.kind === "claude-result" && event.eventId
        ? m.attempts?.find(a => a.event === event.eventId) : undefined;
      if (turn && event.kind === "claude-result" && (event.error !== false || turn.revision !== event.intentRevision ||
          turn.session !== event.sessionId || turn.responseDigest !== event.responseDigest ||
          (event.attemptId && turn.operation !== event.attemptId))) throw Error("RECEIPT_MISMATCH");
      let rules: { id: string; revision: number }[];
      if (event.contextId) {
        const { canonical } = this.contexts.read(id, event.contextId).prepared;
        if (canonical.intent.revision !== event.intentRevision) throw Error("CONTEXT_MISMATCH");
        rules = canonical.rules;
      } else rules = this.knowledge.view(id).rules;
      const ruleSet = turn?.ruleSet ?? digest(rules.map(r => [r.id, r.revision]));
      const item = { ...event, ...(turn && { attemptId: turn.operation }), ruleSet, mission: id, intentId: m.intentId, receivedAt: new Date().toISOString(), id: randomUUID() };
      this.log.insert(item);
      return item;
    });
  }
}
