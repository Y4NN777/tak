import {it,expect} from "vitest";
import {fixture} from "./turn-fixture.js";
import {Controller} from "../src/application/controller.js";
import {openLocal} from "../src/cli/local.js";

const yes=async()=>{};
async function setup(){
  const f=await fixture();
  const {memory,requests:r}=f.local;
  const {generation}=await memory.start("manual","C",5,[],yes);
  const parts=["Prototype","License?","Use JSON"];
  await memory.add(generation,"prompt",async()=>parts.join(" "));
  const ids=await r.track(memory.read(generation).events[0]!.id,parts,yes);
  const main=ids[0]!;
  await r.link(main,f.id,yes);
  return {...f,r,main,question:ids[1]!,change:ids[2]!};
}

it("records a side answer and steering without closing or resuming the main request",async()=>{
  const f=await setup();
  try{
    const {r,main,question,change}=f;
    await r.mark(main,main,"side",question,yes);
    await r.mark(question,question,"answer",null,yes);
    await r.mark(main,main,"interrupt",null,yes);
    await r.mark(main,main,"steer",change,yes);
    expect(r.show(main)).toMatchObject({status:"interrupted",open:true,next:"confirm-resumption"});
    expect(r.show(question)).toMatchObject({status:"answered",open:false});
    await expect(r.mark(main,main,"answer",null,yes)).rejects.toThrow();
    const reopened=openLocal(f.home,f.dir);
    try{
      await reopened.requests.mark(main,main,"resume","manual",yes);
      expect(reopened.requests.show(main).next).toBe("correct");
      expect(reopened.requests.show(main).events.map(e=>e.kind)).toEqual(["side","interrupt","steer","resume"]);
    }finally{reopened.close();}
  }finally{f.close();}
});

it("does not let an abandoned sibling change the current branch or inherit its proof",async()=>{
  const f=await setup();
  try{
    const {r,main,change}=f;
    const before=f.m.inspect(f.id);
    const first=await r.mark(main,main,"fork",main,yes);
    const second=await r.mark(main,first.path,"fork",main,yes);
    await expect(r.mark(main,first.path,"steer",change,yes)).rejects.toThrow("STALE_PATH");
    expect(r.show(main)).toMatchObject({path:second.path,commitment:null,open:true});
    await expect(r.link(main,f.id,yes)).rejects.toThrow();
    expect(f.m.inspect(f.id)).toEqual(before);
  }finally{f.close();}
});

it("distinguishes queue, replacement and cancellation, and rejects stale approvals",async()=>{
  const f=await setup();
  try{
    const {r,question,change}=f;
    await r.mark(question,question,"queue",null,yes);
    expect(r.show(question).status).toBe("queued");
    await expect(r.mark(question,question,"cancel",null,async()=>{
      await r.mark(question,question,"steer",change,yes);
    })).rejects.toThrow("STALE");
    await r.mark(question,question,"replace",change,yes);
    expect(r.show(question)).toMatchObject({status:"superseded",open:false});
    await r.mark(change,change,"cancel",null,yes);
    expect(r.show(change)).toMatchObject({status:"cancelled",open:false});
    await expect(r.link(change,f.id,yes)).rejects.toThrow();
  }finally{f.close();}
});

it("requires inspection of an unknown effect before manual resume and never replays",async()=>{
  const f=await setup();
  try{
    let calls=0;
    const c=new Controller(f.local.knowledge,f.local.observations,{
      interruptible:false,refresh:async()=>"fixture",async start(){calls++;return {status:"unknown"};}
    });
    const stop=await f.stop();
    await c.authorize(f.id,stop,1,2,yes);
    await c.send(f.id,stop,yes);
    const {r,main}=f;
    expect(r.show(main)).toMatchObject({status:"uncertain",next:"reconcile"});
    await expect(r.mark(main,main,"resume","manual",yes)).rejects.toThrow();
    await expect(r.link(main,null,yes)).rejects.toThrow();
    await c.reconcile(f.id,{operation:c.history(f.id)[0]!.operation,session:f.session,outcome:"finished",reference:"inspection"},yes);
    expect(r.show(main).next).toBe("correct");
    expect(calls).toBe(1);
  }finally{f.close();}
});

it.each(["claude","codex"] as const)("keeps %s gap signals through duplicate submissions and out-of-order stops",async agent=>{
  const f=await setup();
  try{
    const {r,main,local}=f;
    const session="host";
    const host=local.interactive;
    const start={session,turn:null,kind:"SessionStart" as const};
    host.handle(agent,start);
    await host.attach(f.id,agent,session,yes);
    const key=host.list()[0]!.generation;
    const prompt={session,turn:"first",kind:"UserPromptSubmit" as const};
    host.handle(agent,prompt);
    host.handle(agent,prompt);
    expect(r.show(main).events).toEqual([]);
    host.handle(agent,{...prompt,turn:"second"});
    host.handle(agent,{...prompt,kind:"Stop"});
    expect(r.show(main)).toMatchObject({status:"interrupted",events:[{origin:"missing-stop"}]});
    host.handle(agent,{...prompt,kind:"Stop",turn:"second"});
    expect(r.show(main).status).toBe("interrupted");
    await r.mark(main,main,"resume",key,yes);
    host.handle(agent,{...start,compact:true});
    host.handle(agent,{...start,compact:true});
    expect(r.show(main).events.map(e=>e.kind)).toEqual(["interrupt","resume","compact"]);
    expect(r.show(main).status).toBe("interrupted");
    await host.detach(f.id,agent,session,yes);
    await expect(r.mark(main,main,"resume",key,yes)).rejects.toThrow();
  }finally{f.close();}
});

it("rejects replacement approval when the proposed successor has changed paths",async()=>{
  const f=await setup();
  try{
    const {r,main,change}=f;
    await expect(r.mark(main,main,"replace",change,async()=>{
      await r.mark(change,change,"fork",change,yes);
    })).rejects.toThrow("STALE_APPROVAL");
    expect(r.show(main).open).toBe(true);
  }finally{f.close();}
});

it("reports a missing receipt when detaching with an outstanding submission",async()=>{
  const f=await setup();
  try{
    const h=f.local.interactive;
    const session="pending";
    h.handle("codex",{session,kind:"SessionStart",turn:null});
    await h.attach(f.id,"codex",session,yes);
    h.handle("codex",{session,kind:"UserPromptSubmit",turn:"pending"});
    await h.detach(f.id,"codex",session,yes);
    expect(f.r.show(f.main)).toMatchObject({status:"interrupted",events:[{origin:"missing-stop"}]});
  }finally{f.close();}
});
