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
  z.strictObject({ ...reported, kind: z.literal("action"), subject: text }),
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
      eventId: result.uuid, error: result.is_error ?? null, payloadRef } as const;
  }
  if (event.kind === "artifact") {
    const { before, after, ...meta } = event;
    const { inspectApi } = await import("../adapters/artifact.js");
    return { ...meta, producerId: "typescript", ...inspectApi(before, after), payloadRef } as const;
  }
  return { ...event, producerId: "manual", payloadRef } as const;
}

export type Observation = Awaited<ReturnType<typeof normalize>> & {
  id: string; mission: string; receivedAt: string; intentId: string;
};
