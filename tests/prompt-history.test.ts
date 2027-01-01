import {expect,it} from "vitest";
import {fixture} from "./turn-fixture.js";
import {Controller} from "../src/application/controller.js";
const yes=async()=>{};

it("contrasts repeated steering with an observed alternative and keeps uncertain actions open",async()=>{
  const f=await fixture();
  try{
    const {memory,requests:r,prompts}=f.local;
    const {generation:g}=await memory.start("manual","C",5,[],yes);
    const ids:string[]=[];
    for(const change of ["Keep API","Keep API","Keep tests"]){
      await memory.add(g,"prompt",async()=>"Fix "+change);
      const [id,steer]=await r.track(memory.read(g).events.at(-1)!.id,["Fix",change],yes);
      ids.push(id!);
      await memory.add(g,"reply",async()=>"Plan");
      await r.offer(id!,memory.read(g).events.at(-1)!.id,yes);
      await r.mark(id!,id!,"steer",steer!,yes);
    }
    await r.link(ids[0]!,f.id,yes);
    const c=new Controller(f.local.knowledge,f.local.observations,{interruptible:false,refresh:async()=>"host",
      start:async()=>({status:"unknown"})});
    const stop=await f.stop();
    await c.authorize(f.id,stop,1,2,yes);
    await c.send(f.id,stop,yes);
    const view=prompts.history(g);
    expect(view.patterns[0]).toMatchObject({text:"Keep API",examples:ids.slice(0,2),contrast:[ids[2]],sample:3});
    expect(view.threads[0]).toMatchObject({response:{content:"Plan"},actions:[{delegated:true,status:"unknown"}],outcome:"uncertain"});
    expect(view.reminders.map(x=>x.id)).toContain(ids[2]);
    expect(view.events).toHaveLength(6);
    await memory.revoke(g,yes);
    expect(()=>prompts.history(g)).toThrow();
  }finally{f.close();}
});

it("flags an earlier unanswered request when the user moves on, without inventing a response",async()=>{
  const f=await fixture();
  try{
    const {memory,requests,prompts}=f.local;
    const {generation:g}=await memory.start("manual","B",5,[],yes);
    await memory.add(g,"prompt",async()=>"Review every screen");
    const [id]=await requests.track(memory.read(g).events[0]!.id,[],yes);
    await memory.add(g,"prompt",async()=>"Which license?");
    expect(prompts.history(g).reminders[0]).toMatchObject({id,reason:"earlier-open-request"});
    expect(prompts.history(g).threads[0]!.response).toBeNull();
    await requests.mark(id!,id!,"answer",null,yes);
    expect(prompts.history(g).reminders).toEqual([]);
  }finally{f.close();}
});
