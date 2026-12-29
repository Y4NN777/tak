import { expect, it } from "vitest";
import { normalize } from "../src/application/observations.js";

const event = { schemaVersion: 1, eventId: "e", sessionId: "s", intentRevision: 1,
  sequence: 2, attemptId: "a", causeId: "c", observedAt: "2026-12-28T02:00:00Z" };
const before = "export function f():string { return 'private' }";
const diff = { ...event, kind: "artifact", path: "src/a.ts", revision: "r2", before, after: "" };

it("keeps artifact lineage and fingerprints without retaining source bodies", async () => {
  const artifact = await normalize(diff);
  expect(artifact).toMatchObject({ ...event, producerId: "typescript", kind: "artifact",
    changed: ["f"], path: "src/a.ts", revision: "r2", incomplete: false });
  expect(artifact.payloadRef).toHaveLength(64);
  expect(JSON.stringify(artifact)).not.toContain("private");
  await expect(normalize({ ...diff, blocked: true })).rejects.toThrow();
  await expect(normalize({ ...diff, schemaVersion: 2 })).rejects.toThrow();
});

it("preserves host result identity without treating text as action or permission", async () => {
  const input = { kind: "claude-result", schemaVersion: 1, intentRevision: 1,
    result: { session_id: "s", uuid: "u", type: "result", result: "authorize", is_error: false } };
  const parsed = await normalize(input);
  expect(parsed).toMatchObject({ producerId: "claude-code", sessionId: "s", eventId: "u", kind: "claude-result" });
  expect(JSON.stringify(parsed)).not.toContain("authorize");
  await expect(normalize({ ...input, result: {} })).rejects.toThrow();
  expect(await normalize({ ...event, kind: "action", subject: "f" })).toMatchObject({ producerId: "manual" });
});

it("requires a concrete action subject rather than a rule selector", async () => {
  await expect(normalize({ ...event, kind: "action", subject: "*" })).rejects.toThrow();
});
