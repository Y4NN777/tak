import { expect, it } from "vitest";
import { claudeTurnHost } from "../src/hosts/continuation.js";

it("S4.3 resumes only the specified session with tools disabled and validates the terminal event", async () => {
  const session = crypto.randomUUID();
  const event = crypto.randomUUID();
  let reported = session, calls = 0;
  const host = claudeTurnHost("aclaude", async (_, args) => {
    const ok = (stdout: string) => ({ status: 0, signal: null, stdout, stderr: "" });
    if (args[0] === "--help") return ok("--print --resume --safe-mode --output-format --tools");
    if (args[0] === "--version") return ok("test");
    calls++;
    expect(args).toEqual(["--resume", session, "--safe-mode", "--print", "--output-format", "json", "--tools", "", "--", "prompt"]);
    return ok(JSON.stringify({ type: "result", is_error: false, uuid: event, session_id: reported, result: "ok" }));
  });
  const recipient = await host.refresh();
  expect(recipient).toBeTruthy();
  const run = () => host.start({ session, recipient: recipient!, prompt: "prompt", operation: "op" },
    new AbortController().signal);
  expect(await run()).toEqual({ status: "finished", session, event, response: "ok" });
  reported = crypto.randomUUID();
  expect(await run()).toEqual({ status: "unknown" });
  expect(calls).toBe(2);
  expect(await claudeTurnHost(undefined, async () => { throw Error(); }).refresh()).toBeNull();
});

it("offers a manual CLI proposal without pretending to dispatch or granting automatic authority", async () => {
  const { vi } = await import("vitest");
  const { fixture } = await import("./turn-fixture.js");
  const { missionCommand } = await import("../src/cli/mission.js");
  const f = await fixture();
  vi.stubEnv("TAK_HOME", f.home);
  vi.stubEnv("TAK_CLAUDE_BIN", undefined);
  const { realpathSync } = await import("node:fs");
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(realpathSync(f.dir));
  try {
    const cause = await f.stop();
    const proposal = await missionCommand(["next", f.id, cause, "steps"]);
    expect(proposal).toMatchObject({ target: f.b });
    const handoff = await missionCommand(["continue", f.id, cause, "steps"]);
    expect(handoff).toMatchObject({ status: "manual", dispatched: false });
    expect(await missionCommand(["attempts", f.id])).toEqual([]);
    await expect(missionCommand(["automatic", f.id, cause, "2", "2"])).rejects.toThrow("MANUAL_ONLY");
  } finally { cwd.mockRestore(); vi.unstubAllEnvs(); f.close(); }
});
