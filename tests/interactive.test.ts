import { it, expect } from "vitest";
import { fixture } from "./turn-fixture.js";
import { openLocal } from "../src/cli/local.js";

const yes = async () => {};
it.each(["claude","codex"] as const)("binds %s by project and session and journals turns across restarts", async agent => {
  const f = await fixture();
  const s = f.local.interactive;
  const session = crypto.randomUUID();
  const event = { session,turn:null,kind:"SessionStart" as const };
  const prompt = { ...event,kind:"UserPromptSubmit" as const,turn:agent === "codex" ? "turn" : null };
  try {
    expect(s.handle(agent,event)).toEqual({});
    expect(s.handle(agent,prompt)).toEqual({});
    await expect(s.attach(f.id,agent,session,async () => { throw Error("no"); })).rejects.toThrow();
    await s.attach(f.id,agent,session,yes);
    expect(s.handle(agent === "claude" ? "codex" : "claude",prompt)).toEqual({});
    expect(s.handle(agent,{...prompt,session:"other"})).toEqual({});
    const db = openLocal(f.home,f.dir);
    try {
      const result = JSON.stringify(db.interactive.handle(agent,prompt));
      expect(result).toContain("Keep API");
      expect(result).toContain(f.b);
      expect(result).not.toContain("Internal fix applied");
      const stop = {...prompt,kind:"Stop" as const};
      db.interactive.handle(agent,stop);
      db.interactive.handle(agent,stop);
      expect(db.observations.list(f.id).map(e => e.kind)).toEqual(["interactive-prompt","interactive-stop"]);
      expect(db.verification.inspect(f.id).next).toBe("correct");
      expect(JSON.stringify(db.interactive.handle(agent,{...prompt,turn:"second"}))).toContain("Keep API");
      db.interactive.handle(agent,{...event,kind:"SessionEnd"});
      expect(s.handle(agent,prompt)).toEqual({});
    } finally { db.close(); }
  } finally { f.close(); }
});

it.each(["pause","detach","stale"])("withholds context on %s", async mode => {
  const f = await fixture();
  try {
    const s = f.local.interactive;
    const session = "fresh";
    s.handle("claude",{session,turn:null,kind:"SessionStart"});
    const pause = () => f.local.control.transition(f.ref,"pause");
    if (mode === "stale") await expect(s.attach(f.id,"claude",session,async () => { pause(); })).rejects.toThrow();
    else {
      await s.attach(f.id,"claude",session,yes);
      if (mode === "pause") pause();
      else await s.detach(f.id,"claude",session,yes);
    }
    expect(s.handle("claude",{session,turn:null,kind:"UserPromptSubmit"})).toEqual({});
  } finally { f.close(); }
});
