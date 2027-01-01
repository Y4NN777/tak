import {it,expect} from "vitest";
import {scenario} from "./realign-fixture.js";
import {promptCommand} from "../src/cli/prompt.js";

it("defaults to local preparation and never interprets a suggestion as approval",async()=>{
  const f=await scenario();
  try{
    const actions:string[]=[];
    const run=(...args:string[])=>promptCommand(f.local,args,async action=>{actions.push(action);},async()=>"Fix");
    expect(await run("prepare",f.idRequest)).toMatchObject({state:"prepared"});
    expect(await run("history",f.g)).toMatchObject({generation:f.g});
    expect(await run("draft",f.id,"decline")).toBe("Fix");
    await expect(run("queue",f.idRequest,"extra")).rejects.toThrow();
    expect(actions).toEqual([]);
    await run("queue",f.idRequest);
    expect(actions).toEqual(["queue"]);
  }finally{f.close();}
});
