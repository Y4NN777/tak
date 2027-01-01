import {it,expect} from "vitest";
import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {fixture} from "./turn-fixture.js";
import {requestCommand} from "../src/cli/request.js";

const yes=async()=>{};
it.each([["claude","codex"],["codex","claude"],["manual","manual"]] as const)(
  "requires both screen and current interaction evidence after %s to %s", async(from,to)=>{
  const f=await fixture();
  try{
    const {interactive,memory,requests:r,verification:v}=f.local;
    const start={session:"origin",turn:null,kind:"SessionStart" as const};
    if(from!=="manual") interactive.handle(from,start);
    const {generation}=await memory.start(interactive.list()[0]?.generation??"manual","C",10,[],yes);
    const parts=["Interactive prototype","Review every screen","Which license?"];
    if(from==="manual") await memory.add(generation,"prompt",async()=>parts.join(" "));
    else memory.ingest(generation,"prompt",parts.join(" "),"origin-turn");
    const ids=await r.track(memory.read(generation).events[0]!.id,parts,yes);
    const [main,review,side]=[ids[0]!,ids[1]!,ids[2]!];
    const files=["spec","slides","interaction","home","checkout"];
    for(const name of files) writeFileSync(join(f.dir,name),name);
    const draft=f.m.propose(f.m.prepare("Prototype"),{result:"Working screens",
      criteria:files.map(condition=>({condition,method:"human",evidenceScope:"files:"+condition}))});
    const {id}=f.m.confirm(draft,draft.digest!);
    for(const item of [main,review]) await r.link(item,id,yes);
    const mark=(item:string,kind:string,...refs:string[])=>requestCommand(r,["mark",item,item,kind,...refs],yes);
    await mark(main,"side",side);
    await mark(main,"interrupt");
    await mark(side,"answer");
    const check=async(index:number)=>v.judge(id,v.inspect(id).criteria[index]!.id!,"pass",yes);
    await check(0);await check(1);
    expect(r.show(side).open).toBe(false);
    expect(r.show(main).remaining.map(c=>c.condition)).toEqual(files.slice(2));
    if(to==="manual") await mark(main,"resume","manual");
    else{
      interactive.handle(to,{...start,session:"target"});
      await interactive.attach(id,to,"target",yes);
      const target=interactive.list().find(s=>s.agent===to)!;
      interactive.handle(to,{session:"target",kind:"Stop",turn:null});
      expect(r.show(main).status).toBe("interrupted");
      await mark(main,"resume",target.generation);
    }
    await check(2);await check(3);
    expect(()=>v.complete(id,v.inspect(id).fingerprint)).toThrow("INCOMPLETE");
    writeFileSync(join(f.dir,"interaction"),"different build");
    await check(4);
    expect(r.show(main).remaining.map(c=>c.condition)).toEqual(["interaction"]);
    expect(()=>v.complete(id,v.inspect(id).fingerprint)).toThrow("INCOMPLETE");
    await check(2);
    v.complete(id,v.inspect(id).fingerprint);
    expect(r.list().filter(row=>row.open)).toEqual([]);
  }finally{f.close();}
});
