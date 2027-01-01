import {it,expect} from "vitest";
import {fixture} from "./turn-fixture.js";
import {openLocal} from "../src/cli/local.js";
import {mkdirSync} from "node:fs";
import {join} from "node:path";

const yes=async()=>{};
async function pair(){
  const f=await fixture();
  const path=join(f.dir,"similar");
  mkdirSync(path);
  const other=openLocal(f.home,path);
  const m=other.missions;
  const draft=m.propose(m.prepare("Private destination"),{result:"Private destination",
    criteria:[{condition:"Review",method:"human"}]});
  const destination=m.confirm(draft,draft.digest!).id;
  const {memory,requests:r}=f.local;
  const {generation}=await memory.start("manual","C",1,[],yes);
  await memory.add(generation,"prompt",async()=>"Fix parsing. Confidential sibling.");
  const [id]=await r.track(memory.read(generation).events[0]!.id,["Fix parsing.","Confidential sibling."],yes);
  await r.link(id!,f.id,yes);
  return {f,other,r,path,id:id!,destination,generation,close(){other.close();f.close();}};
}

it("shares one reviewed reference only, without grants, session, siblings or mission content",async()=>{
  const p=await pair();
  const {r,path,id,destination,other,f}=p;
  try{
    expect(other.requests.list()).toEqual([]);
    expect(()=>other.requests.show(id)).toThrow();
    await expect(r.link(id,destination,yes)).rejects.toThrow();
    await expect(r.handoff(id,path+"-copy",destination,yes)).rejects.toThrow();
    await expect(r.handoff(id,path,destination,async()=>{throw Error("DENIED");})).rejects.toThrow("DENIED");
    expect(other.requests.incoming()).toEqual([]);
    const before=other.missions.read(destination);
    await r.handoff(id,path,destination,async(_,preview)=>{
      expect(JSON.stringify(preview)).not.toMatch(/Confidential|Private destination/);
    });
    const incoming=other.requests.incoming();
    expect(incoming).toMatchObject([{submitted:"Fix parsing.",mission:destination}]);
    expect(JSON.stringify(incoming)).not.toMatch(/Confidential|Keep API|session|grant/);
    expect(other.memory.list().grants).toEqual([]);
    expect(other.missions.read(destination)).toEqual(before);
    await r.withdraw(id,yes);
    expect(other.requests.incoming()).toEqual([]);
    await r.handoff(id,path,destination,yes);
    await f.local.memory.revoke(p.generation,yes);
    expect(other.requests.incoming()).toEqual([]);
  }finally{p.close();}
});

it("invalidates a delayed handoff, a corrected link and destination policy changes",async()=>{
  const p=await pair();
  const {r,path,id,destination,other}=p;
  try{
    await expect(r.handoff(id,path,destination,async()=>{await other.memory.deny(["prompt"],yes);})).rejects.toThrow();
    await expect(r.handoff(id,path,destination,yes)).rejects.toThrow();
    await other.memory.deny([],yes);
    await r.handoff(id,path,destination,yes);
    await other.memory.deny(["prompt"],yes);
    await other.memory.deny([],yes);
    expect(other.requests.incoming()).toEqual([]);
    await r.handoff(id,path,destination,yes);
    await r.link(id,null,yes);
    expect(other.requests.incoming()).toEqual([]);
  }finally{p.close();}
});

it("rejects a stale link approval that would silently withdraw a new handoff",async()=>{
  const p=await pair();
  try{
    await expect(p.r.link(p.id,null,async()=>{
      await p.r.handoff(p.id,p.path,p.destination,yes);
    })).rejects.toThrow("STALE_APPROVAL");
    expect(p.other.requests.incoming()).toHaveLength(1);
    expect(p.r.show(p.id)).toMatchObject({handoff:{recipient:p.destination}});
  }finally{p.close();}
});
