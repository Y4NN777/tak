import { expect,it,vi } from "vitest";
import { fixture } from "./turn-fixture.js";

it.each(["codex","claude"] as const)("checks authority without rescanning artifacts on stop on %s",async agent=>{
  const f = await fixture();
  const {id,local} = f;
  const start = {kind:"SessionStart" as const,session:"reuse",turn:null};
  const turn = (n:string)=>agent==="claude"?null:n;
  const s = local.interactive;
  try {
    s.handle(agent,start);
    await s.attach(id,agent,start.session,async()=>{});
    const first = s.handle(agent,{...start,kind:"UserPromptSubmit",turn:turn("1")});
    expect(JSON.stringify(first)).toContain("Keep API");
    const measure = vi.spyOn(f.m,"measure");
    s.handle(agent,{...start,kind:"Stop",turn:turn("1")});
    expect(measure).not.toHaveBeenCalled();
    expect(local.observations.list(id).at(-1)?.kind).toBe("interactive-stop");
  } finally {f.close();}
});
