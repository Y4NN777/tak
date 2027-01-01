import {it,expect,vi,afterEach} from "vitest";
import {Controller} from "../src/application/controller.js";
import {openLocal} from "../src/cli/local.js";
import {fixture} from "./turn-fixture.js";

const yes=async()=>{};
afterEach(()=>{vi.useRealTimers();});

it("expires the reviewed window across restart and during refresh without consuming a turn",async()=>{
  const f=await fixture();
  const other=openLocal(f.home,f.dir);
  try{
    vi.useFakeTimers();
    let calls=0,refreshes=0;
    const host={interruptible:true,refresh:async()=>{
      if(++refreshes===4)vi.advanceTimersByTime(1000);
      return "host";
    },start:async()=>{calls++;return {status:"unknown" as const};}};
    const stop=await f.stop();
    const c=new Controller(f.local.knowledge,f.local.observations,host);
    await expect(c.authorize(f.id,stop,1,2,yes,0)).rejects.toThrow("DEADLINE");
    await c.authorize(f.id,stop,1,2,yes,1);
    const next=new Controller(other.knowledge,other.observations,host);
    await expect(next.send(f.id,stop,yes)).rejects.toThrow("DEADLINE");
    expect(calls).toBe(0);
    expect(other.control.status(f.id)).toMatchObject({automaticDispatch:false,
      continuation:{reason:"deadline-expired",used:0,limit:1}});
  }finally{other.close();f.close();}
});

it("withdraws automation during a long run and preserves uncertainty",async()=>{
  const f=await fixture();
  const other=openLocal(f.home,f.dir);
  try{
    const c=new Controller(f.local.knowledge,f.local.observations,{
      interruptible:true,refresh:async()=>"fixture",
      start:async()=>({status:"unknown"}),
    });
    const stop=await f.stop();
    await c.authorize(f.id,stop,2,2,yes);
    await c.send(f.id,stop,yes);
    other.control.transition(other.missions.inspect(f.id),"assisted");
    expect(f.local.control.status(f.id)).toMatchObject({automaticDispatch:false,hostStop:"requested",next:"reconcile"});
    await expect(c.send(f.id,await f.stop(),yes)).rejects.toThrow("UNRESOLVED");
  }finally{other.close();f.close();}
});

it("bounds in-flight waits by the approved deadline",async()=>{
  const f=await fixture();
  try{
    vi.useFakeTimers();
    let started=false,aborted=false;
    const c=new Controller(f.local.knowledge,f.local.observations,{
      interruptible:true,refresh:async()=>"fixture",start:(_,signal)=>{
        started=true;
        signal.addEventListener("abort",()=>{aborted=true;});
        return new Promise(()=>{});
      }
    });
    const stop=await f.stop();
    await c.authorize(f.id,stop,2,2,yes,2);
    const result=c.send(f.id,stop,yes);
    await vi.advanceTimersByTimeAsync(2001);
    expect(started && aborted).toBe(true);
    expect(await result).toMatchObject({status:"unknown"});
    expect(f.local.control.status(f.id).next).toBe("reconcile");
  }finally{f.close();}
});

it("fences the last pending send when another process withdraws during refresh",async()=>{
  const f=await fixture();
  const other=openLocal(f.home,f.dir);
  try{
    let calls=0,refreshes=0;
    const c=new Controller(f.local.knowledge,f.local.observations,{
      interruptible:true,refresh:async()=>{
        if(++refreshes===4) other.control.transition(other.missions.inspect(f.id),"assisted");
        return "fixture";
      },
      start:async()=>{calls++;return {status:"unknown"};},
    });
    const stop=await f.stop();
    await c.authorize(f.id,stop,2,2,yes);
    await expect(c.send(f.id,stop,yes)).rejects.toThrow();
    expect(refreshes).toBe(4);
    expect(calls).toBe(0);
    expect(c.history(f.id)).toEqual([]);
  }finally{other.close();f.close();}
});
