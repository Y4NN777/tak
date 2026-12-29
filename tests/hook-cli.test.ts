import { it, expect } from "vitest";
import { Readable } from "node:stream";
import { fixture } from "./turn-fixture.js";
import { hook } from "../src/cli/hook.js";

it("returns context only on an attached prompt and bounds input", async () => {
  const f = await fixture();
  try {
    const session_id = crypto.randomUUID();
    const input = (name:string) => Readable.from([JSON.stringify({hook_event_name:name,cwd:f.dir,session_id})]);
    const send = (stream:Readable) => hook("claude",stream,f.home,f.dir);
    expect(await send(input("SessionStart"))).toEqual({});
    await f.local.interactive.attach(f.id,"claude",session_id,async () => {});
    expect(JSON.stringify(await send(input("UserPromptSubmit")))).toContain("Keep API");
    expect(await send(input("Stop"))).toEqual({});
    expect(await send(Readable.from(["x".repeat(262145)]))).toEqual({});
    expect(await send(Readable.from(["{"]))).toEqual({});
  } finally { f.close(); }
});
