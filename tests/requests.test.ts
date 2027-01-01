import {it,expect} from "vitest";
import {fixture} from "./turn-fixture.js";
import {openLocal} from "../src/cli/local.js";

const yes=async()=>{};
export async function conversation(){
  const f=await fixture();
  const m=f.local.memory;
  const {generation}=await m.start("manual","C",5,[],yes);
  await m.add(generation,"prompt",async()=>"Fix parsing. Review screens. License?");
  await m.add(generation,"reply",async()=>"I can write a spec.");
  const [prompt,reply]=m.read(generation).events;
  return {...f,generation,prompt:prompt!.id,reply:reply!.id,r:f.local.requests};
}
const parts=["Fix parsing.","Review screens.","License?"];

it("tracks exact prompt spans without granting a mission or assigning agent offers as requests",async()=>{
  const f=await conversation();
  try{
    await expect(f.r.track(f.reply,[],yes)).rejects.toThrow();
    await expect(f.r.track(f.prompt,parts.slice(1),yes)).rejects.toThrow();
    await expect(f.r.track(f.prompt,parts,async()=>{throw Error("DECLINED");})).rejects.toThrow("DECLINED");
    expect(f.r.list()).toEqual([]);
    const ids=await f.r.track(f.prompt,parts,yes);
    expect(f.r.list().map(item=>item.submitted)).toEqual(parts);
    expect(f.r.list().map(item=>item.id)).toEqual(ids);
    await expect(f.r.track(f.prompt,parts,yes)).rejects.toThrow();
    expect(f.local.interactive.list()).toEqual([]);
    const elsewhere=openLocal(f.home,f.dir+"-copy");
    try{
      expect(elsewhere.requests.list()).toEqual([]);
      await expect(elsewhere.requests.track(f.prompt,parts,yes)).rejects.toThrow();
    }finally{elsewhere.close();}
  }finally{f.close();}
});

it("rechecks source consent after approval and removes tracked excerpts on deletion",async()=>{
  const f=await conversation();
  try{
    await f.r.track(f.prompt,parts,yes);
    await f.local.memory.forget(f.generation,f.prompt,yes);
    expect(f.r.list()).toEqual([]);
    await f.local.memory.add(f.generation,"prompt",async()=>"new");
    const entry=f.local.memory.read(f.generation).events.at(-1)!;
    await expect(f.r.track(entry.id,[],async()=>{await f.local.memory.revoke(f.generation,yes);})).rejects.toThrow();
    expect(f.r.list()).toEqual([]);
  }finally{f.close();}
});

function another(f:Awaited<ReturnType<typeof conversation>>){
  const draft=f.m.propose(f.m.prepare("Review"),{result:"Review screens",criteria:[
    {condition:"Reviewed",method:"human",evidenceScope:"files:internal.test.ts"},
  ]});
  return f.m.confirm(draft,draft.digest!);
}

it("rebuilds links, proposals and unresolved questions after a correction and restart",async()=>{
  const f=await conversation();
  try{
    const [a,b,q]=await f.r.track(f.prompt,parts,yes);
    const second=another(f);
    await f.r.offer(a!,f.reply,yes);
    expect(f.r.show(a!)).toMatchObject({offer:{content:"I can write a spec."},commitment:null});
    await f.r.link(a!,f.id,yes);
    await f.r.link(b!,f.id,yes);
    await f.r.link(b!,second.id,yes);
    const before=f.r.list();
    expect(f.r.show(a!)).toMatchObject({commitment:{result:"Fix parsing"},next:"correct"});
    expect(f.r.show(a!).remaining.map(c=>c.condition)).toEqual(["regression"]);
    expect(f.r.show(b!).history.map(h=>h.mission)).toEqual([f.id,second.id]);
    const reopened=openLocal(f.home,f.dir);
    try{
      expect(reopened.requests.list()).toEqual(before);
      expect(reopened.requests.show(b!).commitment?.result).toBe("Review screens");
      expect(reopened.requests.show(q!)).toMatchObject({status:"unassigned",commitment:null,open:true});
      await reopened.requests.link(b!,null,yes);
      expect(f.r.show(b!).commitment).toBeNull();
      await f.local.memory.forget(f.generation,f.reply,yes);
      expect(f.r.show(a!).offer).toBeNull();
    }finally{reopened.close();}
  }finally{f.close();}
});

it("rejects concurrent link changes and never inherits verification from a changed goal",async()=>{
  const f=await conversation();
  try{
    const [a]=await f.r.track(f.prompt,parts,yes);
    const second=another(f);
    await expect(f.r.link(a!,f.id,async()=>{await f.r.link(a!,second.id,yes);})).rejects.toThrow("STALE");
    const criterion=f.m.inspect(second.id).active!.goal.criteria[0]!;
    await f.local.verification.judge(second.id,criterion.id!,"pass",yes);
    f.local.verification.complete(second.id,f.local.verification.inspect(second.id).fingerprint);
    expect(f.r.show(a!).open).toBe(false);
    const draft=f.m.propose(f.m.inspect(second.id),{result:"Different",criteria:[criterion]});
    f.m.confirm(draft,draft.digest!);
    expect(f.r.show(a!)).toMatchObject({open:true,status:"review-link",commitment:null});
  }finally{f.close();}
});

it("refuses an unnumbered offer from a later prompt even in the same session",async()=>{
  const f=await fixture();
  try{
    const {memory,interactive,requests}=f.local;
    interactive.handle("claude",{session:"same",kind:"SessionStart",turn:null});
    const key=interactive.list()[0]!.generation;
    await memory.start(key,"C",5,[],yes);
    for(const topic of ["early","later"]){
      memory.ingest(key,"prompt",topic,null);
      memory.ingest(key,"reply","offer "+topic,null);
    }
    const items=memory.read(key).events;
    const [id]=await requests.track(items[0]!.id,[],yes);
    await expect(requests.offer(id!,items[3]!.id,yes)).rejects.toThrow("REPLY_UNAVAILABLE");
    await requests.offer(id!,items[1]!.id,yes);
    expect(requests.show(id!).offer?.content).toBe("offer early");
  }finally{f.close();}
});
