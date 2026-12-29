import { expect, it } from "vitest";
import { decodeHook, settings } from "../src/hosts/hooks.js";

const base = { session_id: crypto.randomUUID(), cwd: "/tmp", hook_event_name:"UserPromptSubmit", prompt:"private" };

it("retains routing data only and never reads transcripts", () => {
  const event = decodeHook({ ...base, transcript_path:"/private", turn_id:"turn-1" }, "/tmp");
  expect(event).toEqual({ session:base.session_id, kind:"UserPromptSubmit", turn:"turn-1" });
  const end = decodeHook({ ...base,hook_event_name:"Stop",last_assistant_message:"secret" },"/tmp");
  expect(JSON.stringify(end)).not.toMatch(/private|secret/);
});

it("rejects mismatched projects, subagents, empty sessions and unsupported events", () => {
  for (const patch of [{cwd:"/"},{session_id:""},{agent_id:"child"},{hook_event_name:"PermissionRequest"}]) {
    expect(() => decodeHook({...base,...patch},"/tmp")).toThrow();
  }
});

it("renders a project hook fragment with quoted executable paths and a timeout", () => {
  const { hooks } = settings("codex","/Node path","/O'Brien/tk");
  expect(Object.keys(hooks)).toEqual(["SessionStart","UserPromptSubmit","Stop","SessionEnd"]);
  expect(hooks.Stop![0]!.hooks[0]).toMatchObject({type:"command", timeout:5,
    command:"'/Node path' '/O'\\''Brien/tk' hook codex"});
});

it("respects the real Codex SessionEnd deadline", () => {
  expect(settings("codex","node","tk").hooks.SessionEnd![0]!.hooks[0]!.timeout).toBeLessThanOrEqual(3);
});
