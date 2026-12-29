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
      expect(JSON.stringify(db.interactive.handle(agent,{...prompt,turn:"second"}))).toContain(f.id);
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

it("requires new approval when a host restarts under an old ID after a lost end event", async () => {
  const f = await fixture();
  try {
    const s = f.local.interactive;
    const start = { session:"old",turn:null,kind:"SessionStart" as const };
    s.handle("codex",start);
    await s.attach(f.id,"codex","old",yes);
    s.handle("codex",start);
    expect(s.handle("codex",{...start,kind:"UserPromptSubmit",turn:"new"})).toEqual({});
  } finally { f.close(); }
});

it("does not pair a stale unnumbered stop with an earlier authorized prompt", async () => {
  const f = await fixture();
  try {
    const s = f.local.interactive;
    const start = { session:"fresh",turn:null,kind:"SessionStart" as const };
    s.handle("claude",start);
    await s.attach(f.id,"claude","fresh",yes);
    s.handle("claude",{...start,kind:"UserPromptSubmit"});
    f.local.control.transition(f.ref,"pause");
    s.handle("claude",{...start,kind:"UserPromptSubmit"});
    s.handle("claude",{...start,kind:"Stop"});
    expect(f.local.observations.list(f.id)).toHaveLength(1);
  } finally { f.close(); }
});

it("uses a short reference after a matched stop and restores full context after compaction", async () => {
  const f = await fixture();
  try {
    const s = f.local.interactive;
    const start = { session:"ref",turn:null,kind:"SessionStart" as const };
    s.handle("codex",start);
    await s.attach(f.id,"codex","ref",yes);
    const send = (turn:string) => JSON.stringify(s.handle("codex",{...start,kind:"UserPromptSubmit",turn}));
    expect(send("first")).toContain("Keep API");
    expect(send("first")).toBe("{}");
    s.handle("codex",{...start,kind:"Stop",turn:"first"});
    const reference = send("second");
    expect(reference).toContain(f.id);
    expect(reference).not.toContain("Keep API");
    s.handle("codex",{...start,kind:"Stop",turn:"second"});
    s.handle("codex",{...start,compact:true});
    expect(send("third")).toContain("Keep API");
    expect(send("lost")).toContain("Keep API");
  } finally { f.close(); }
});
