import {it,expect} from "vitest";
import {fixture} from "./turn-fixture.js";
import {attentionCommand} from "../src/cli/attention.js";
it("keeps observation read-only and requires exact review for recording and deletion",async()=>{
  const f=await fixture();
  try{
    const actions:string[]=[];
    const run=(...args:string[])=>attentionCommand(f.local,args,async action=>{actions.push(action);});
    expect(await run("observer")).toEqual(f.local.attention.view("observer"));
    await expect(run("automatic")).rejects.toThrow();
    await expect(run("coach","extra")).rejects.toThrow();
    expect(actions).toEqual([]);
    await run("record",f.id,"demo","10","15","complete");
    expect(await run("timing","demo",f.id)).toMatchObject({activeMs:5,msPerVerified:null});
    await run("erase","demo");
    expect(actions).toEqual(["record","erase"]);
  }finally{f.close();}
});
