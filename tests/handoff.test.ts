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
    expect(args).toEqual(["--resume", session, "--safe-mode", "--print", "--output-format", "json", "--tools", "", "prompt"]);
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
