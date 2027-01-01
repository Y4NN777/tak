import {it,expect} from "vitest";
import {scenario,yes} from "./realign-fixture.js";
import {openLocal} from "../src/cli/local.js";

it.each(["claude","codex"] as const)("rebuilds after steering and compaction, with distinct receipts on %s",async agent=>{
  const f=await scenario(agent);
  try{
    const a=f.local.alignmentWindow,id=f.idRequest;
    const other={...f.start,session:"unrelated"};
    f.h.handle(agent,other);
    const g=f.h.list().find(s=>s.session==="unrelated")!.generation;
    await f.local.memory.start(g,"C",5,[],yes);
    await f.local.memory.add(g,"prompt",async()=>"OTHER SESSION");
    const draft=a.prepare(id);
    expect(draft.state).toBe("prepared");
    expect(draft.prompt).toContain("Include unicode");
    expect(draft.prompt).toContain("Keep API");
    expect(draft.prompt).toContain(f.b);
    expect(draft.prompt).not.toContain("OTHER SESSION");
    expect(draft.prompt).not.toContain("assumptions");
    await expect(a.queue(id,async()=>{throw Error("reject");})).rejects.toThrow("reject");
    expect(a.status(id).state).toBe("prepared");
    await a.queue(id,yes);
    expect(f.h.handle(agent,{...other,kind:"UserPromptSubmit",turn:"two"})).toEqual({});
    expect(JSON.stringify(f.submit("two"))).toContain("Include unicode");
    expect(f.submit("two")).toEqual({});
    const next=openLocal(f.home,f.dir);
    try{
      expect(next.alignmentWindow.status(id).state).toBe("delivered");
      f.h.handle(agent,{...f.start,kind:"Stop",turn:"two"});
      expect(a.status(id).state).toBe("acknowledged");
      await f.r.mark(id,id,"resume",f.g,yes);
      expect(a.status(id).state).toBe("resumed");
      expect(JSON.stringify(f.submit("three"))).not.toContain("Include unicode");
      expect(f.m.read(f.id).attempts??[]).toEqual([]);
    }finally{next.close();}
  }finally{f.close();}
});

it("drops stale delivery and leaves a copyable local handoff after detach",async()=>{
  const f=await scenario();
  try{
    const a=f.local.alignmentWindow;
    await a.queue(f.idRequest,yes);
    await f.steer("Only ASCII");
    expect(JSON.stringify(f.submit("two"))).not.toContain("Include unicode");
    await f.h.detach(f.id,"codex","active",yes);
    const manual=a.prepare(f.idRequest);
    expect(manual.route).toBe("manual");
    expect(manual.prompt).toContain("Only ASCII");
    expect(manual.prompt).not.toContain("Include unicode");
    await expect(a.queue(f.idRequest,yes)).rejects.toThrow();
  }finally{f.close();}
});

it("invalidates queued permission immediately after a newer steer and allows replacement",async()=>{
  const f=await scenario();
  try{
    const a=f.local.alignmentWindow,id=f.idRequest;
    await a.queue(id,yes);
    await f.steer("Use graphemes");
    expect(a.status(id).state).toBe("stale");
    await a.queue(id,yes);
    expect(JSON.stringify(f.submit("two"))).toContain("Use graphemes");
  }finally{f.close();}
});

it("does not deliver a correction from a superseded path or a foreign thread",async()=>{
  const f=await scenario();
  try{
    const id=f.idRequest,a=f.local.alignmentWindow;
    const correction=await f.track("Alternative");
    await f.r.mark(id,id,"steer",correction,yes);
    await f.r.mark(correction,correction,"fork",correction,yes);
    expect(()=>a.prepare(id)).toThrow("REVIEW_STEERING");
  }finally{f.close();}
});

it("withdraws a queued realignment without revoking ordinary attachment or replaying it",async()=>{
  const f=await scenario();
  try{
    const a=f.local.alignmentWindow,id=f.idRequest;
    await a.queue(id,yes);
    await a.withdraw(id,yes);
    expect(a.status(id).state).toBe("withdrawn");
    const turn=JSON.stringify(f.submit("two"));
    expect(turn).toContain("Keep API");
    expect(turn).not.toContain("Include unicode");
  }finally{f.close();}
});

it("cannot resurrect a forgotten correction on the next hook",async()=>{
  const f=await scenario();
  try{
    const a=f.local.alignmentWindow,id=f.idRequest;
    await a.queue(id,yes);
    await f.local.memory.forget(f.g,f.local.memory.read(f.g).events.at(-1)!.id,yes);
    expect(JSON.stringify(f.submit("two"))).not.toContain("Include unicode");
    expect(a.status(id).state).toBe("stale");
  }finally{f.close();}
});
