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
