import { expect, it } from "vitest";
import { receive } from "../src/hosts/native-protocol.js";

const session = crypto.randomUUID(), event = crypto.randomUUID();
const result = { type: "result", uuid: event, session_id: session, result: "done", is_error: false };
const lines = (...items: unknown[]) => items.map(i => JSON.stringify(i)).join("\n") + "\n";
const thread = { type: "thread.started", thread_id: session };
const start = { type: "turn.started" }, end = { type: "turn.completed" };
const answer = { type: "item.completed", item: { id: "item_1", type: "agent_message", phase: "final_answer", text: "ok" } };

it("accepts exactly one successful Claude terminal result and no tool calls", () => {
  expect(receive("claude", lines(result))).toMatchObject({ session, event, response: "done" });
  for (const body of [lines(result, result), lines({ ...result, is_error: true }), "private", ""]) {
    expect(() => receive("claude", body)).toThrow("INVALID_NATIVE_RECEIPT");
  }
});

it("requires a complete Codex turn and scopes item identity to the thread", () => {
  expect(receive("codex", lines(thread, start, answer, end))).toMatchObject({
    session, event: session + ":item_1", response: "ok",
  });
  for (const body of [lines(thread, start, answer), lines(thread, start, end, answer),
    lines(thread, start, { type: "turn.failed" }, answer, end), lines(thread, start, answer, answer, end),
    lines(thread, start, { type: "item.completed", item: { type: "command_execution" } }, answer, end)]) {
    expect(() => receive("codex", body)).toThrow("INVALID_NATIVE_RECEIPT");
  }
});
