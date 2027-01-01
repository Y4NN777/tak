import {it,expect} from "vitest";
import {fixture} from "./turn-fixture.js";
import {openLocal} from "../src/cli/local.js";
const yes=async()=>{};

it("silences only current coaching, across restart, never the underlying decision",async()=>{
  const f=await fixture();
  try{
    const a=f.local.attention;
    const [decision,tip]=a.view("coach");
    await expect(a.dismiss(decision!.id,yes)).rejects.toThrow();
    await expect(a.dismiss(tip!.id,async()=>{throw Error("no");})).rejects.toThrow("no");
    await a.dismiss(tip!.id,yes);
    const other=openLocal(f.home,f.dir);
    try{expect(other.attention.view("coach")).toEqual([decision]);}finally{other.close();}
    expect(f.m.read(f.id).grant).toBeUndefined();
    await expect(a.dismiss(tip!.id,yes)).rejects.toThrow();
  }finally{f.close();}
});

it("unions voluntary active time and keeps failures, missing coverage and demo separate",async()=>{
  const f=await fixture();
  try{
    const t=f.local.timing;
    const second=f.m.prepare("Other").id;
    const ids=[f.id,second];
    expect(t.report("tak",ids).missing).toEqual(ids);
    await expect(t.record(f.id,"tak",500,200,"complete",yes)).rejects.toThrow();
    await expect(t.record(f.id,"tak",100,200,"complete",async()=>{throw Error("no");})).rejects.toThrow("no");
    await t.record(f.id,"tak",100,300,"complete",yes);
    await t.record(second,"tak",200,400,"partial",yes);
    expect(t.report("tak",ids)).toMatchObject({activeMs:300,overlapMs:100,verified:0,msPerVerified:null,missing:[second]});
    expect(t.report("demo",ids).activeMs).toBe(0);
    const other=openLocal(f.home,f.dir+"2");
    try{expect(()=>other.timing.report("tak",ids)).toThrow();}finally{other.close();}
    await t.erase("tak",yes);
    expect(t.report("tak",ids).activeMs).toBe(0);
  }finally{f.close();}
});
