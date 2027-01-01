import {it,expect} from "vitest";
import {Readable} from "node:stream";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {fixture} from "./turn-fixture.js";
import {hook} from "../src/cli/hook.js";
import {command} from "../src/cli/memory.js";

const yes=async()=>{};
it.each(["claude","codex"] as const)("collects only authorized %s hook fields before attachment",async agent=>{
  const f=await fixture();
  try{
    const send=(kind:string,extra={})=>hook(agent,Readable.from([JSON.stringify({
      hook_event_name:kind,session_id:"new",cwd:f.dir,...extra,
    })]),f.home,f.dir);
    await send("SessionStart");
    const m=f.local.memory;
    const key=m.list().sessions[0]!.generation;
    await send("UserPromptSubmit",{prompt:"before consent"});
    await command(m,["start",key,"C","10"],yes);
    expect(await send("UserPromptSubmit",{prompt:"submitted",draft:"never record",turn_id:"t1"})).toEqual({});
    await send("Stop",{last_assistant_message:"observed answer",turn_id:"t1"});
    await send("Stop",{turn_id:"t2"});
    await send("UserPromptSubmit",{prompt:"token=notRecorded"});
    await send("UserPromptSubmit",{prompt:"shouldNotPersist",restricted:true});
    expect(m.read(key).events.map(e=>e.coverage)).toEqual(["observed","observed","unavailable","filtered","filtered"]);
    const exported=JSON.stringify(await command(m,["show",key],yes));
    expect(exported).toContain("observed answer");
    expect(m.read(key).coverage).toMatchObject({prompt:"observed",reply:"observed",action:"unavailable",draft:"denied"});
    for(const secret of ["never record","notRecorded","before consent","shouldNotPersist"]){
      expect(exported).not.toContain(secret);
      expect(readFileSync(join(f.home,"tak.sqlite")).includes(secret)).toBe(false);
    }
    expect(f.local.interactive.list()[0]?.binding).toBeUndefined();
    await send("SessionEnd");
    expect(m.read(key).active).toBe(false);
    expect(m.read(key,"submitted").events).toHaveLength(1);
  }finally{f.close();}
});

it("allows explicit offline material without a host binding or mission",async()=>{
  const f=await fixture();
  try{
    const m=f.local.memory;
    const {generation}=await m.start("manual","B",5,[],yes);
    await command(m,["add",generation,"prompt"],yes,async()=>"offline example");
    expect(m.read(generation).events[0]).toMatchObject({source:"manual",content:"offline example"});
    expect(f.local.interactive.list()).toEqual([]);
    await expect(command(m,["add",generation,"draft"],yes)).rejects.toThrow();
    await expect(command(m,["start","manual","B","1"],async()=>{throw Error("DENIED");})).rejects.toThrow("DENIED");
    await command(m,["revoke",generation],yes);
    expect(m.list().grants).toEqual([]);
  }finally{f.close();}
});
