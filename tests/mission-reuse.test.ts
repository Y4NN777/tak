import { expect,it,vi } from "vitest";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fixture } from "./turn-fixture.js";
import { openLocal } from "../src/cli/local.js";

it.each(["codex","claude"] as const)("reuses only matched progress and refreshes changed artifacts on %s",async agent=>{
  const f = await fixture();
  const {id,local,dir,home} = f;
  const start = {kind:"SessionStart" as const,session:"reuse",turn:null};
  const turn = (n:string)=>agent==="claude"?null:n;
  const s = local.interactive;
  try {
    s.handle(agent,start);
    await s.attach(id,agent,start.session,async()=>{});
    const first = s.handle(agent,{...start,kind:"UserPromptSubmit",turn:turn("1")});
    expect(JSON.stringify(first)).toContain("Keep API");
    const measure = vi.spyOn(f.m,"measure");
    s.handle(agent,{...start,kind:"Stop",turn:turn("1")});
    expect(measure).not.toHaveBeenCalled();
    const reopened = openLocal(home,dir);
    try {
      const api = reopened.interactive;
      const send = (n:string)=>JSON.parse(api.handle(agent,{...start,kind:"UserPromptSubmit",turn:turn(n)}).hookSpecificOutput!.additionalContext);
      const stop = (n:string)=>api.handle(agent,{...start,kind:"Stop",turn:turn(n)});
      const same = send("2");
      expect(same.changes).toEqual([]);
      expect(same.goal).toBeUndefined();
      stop("2");
      writeFileSync(join(dir,"internal.test.ts"),"new");
      const changed = send("3");
      expect(changed.changes).toEqual([[f.a,"unknown"]]);
      expect([...sameStatus(first),...changed.changes].reduce((map,[k,v])=>map.set(k,v),new Map()))
        .toEqual(new Map(f.v.inspect(id).criteria.map(c=>[c.id,c.status])));
      expect(local.observations.list(id).at(-1)).toMatchObject({delivery:{mode:"reference",reason:"matched-stop",changed:1}});
      expect(send("4").goal.constraints).toEqual(["Keep API"]);
      stop("4");
      api.handle(agent,{...start,compact:true});
      expect(send("5").goal).toBeDefined();
      stop("5");
      const ref = f.m.propose(f.ref,{result:"changed",criteria:[{condition:"new",method:"human"}]});
      f.m.confirm(ref,ref.digest!);
      expect(api.handle(agent,{...start,kind:"UserPromptSubmit",turn:turn("6")})).toEqual({});
      await api.attach(id,agent,start.session,async()=>{});
      expect(send("7").goal.result).toBe("changed");
    } finally {reopened.close();}
  } finally {f.close();}
});

function sameStatus(result:unknown):[string,string][] {
  return JSON.parse((result as {hookSpecificOutput:{additionalContext:string}}).hookSpecificOutput.additionalContext).status;
}

it("does not use an ambiguous unnumbered stop to authorize a reference",async()=>{
  const f=await fixture();
  try {
    const api=f.local.interactive;
    const event={session:"overlap",turn:null};
    api.handle("claude",{...event,kind:"SessionStart"});
    await api.attach(f.id,"claude",event.session,async()=>{});
    const send=()=>JSON.stringify(api.handle("claude",{...event,kind:"UserPromptSubmit"}));
    send();
    expect(send()).toContain("Keep API");
    api.handle("claude",{...event,kind:"Stop"});
    expect(send()).toContain("Keep API");
    expect(f.local.observations.list(f.id).some(o=>o.kind==="interactive-stop")).toBe(false);
  } finally {f.close();}
});

it("keeps the previous status reference when every criterion changes",async()=>{
  const f=await fixture();
  try {
    const api=f.local.interactive;
    const event={session:"both",turn:null};
    api.handle("claude",{...event,kind:"SessionStart"});
    await api.attach(f.id,"claude",event.session,async()=>{});
    const send=()=>api.handle("claude",{...event,kind:"UserPromptSubmit"});
    send();
    api.handle("claude",{...event,kind:"Stop"});
    for(const name of ["internal","regression"]) writeFileSync(join(f.dir,name+".test.ts"),"new");
    expect(sameStatus(send())).toEqual([[f.a,"unknown"],[f.b,"unknown"]]);
    expect(f.local.observations.list(f.id).at(-1)).toMatchObject({delivery:{reason:"status-shorter",omitted:0}});
  } finally {f.close();}
});

it.each(["compact","reattach"])("keeps unresolved Claude stops ambiguous through %s",async mode=>{
  const f=await fixture();
  try {
    const api=f.local.interactive;
    const start={session:"lost",turn:null,kind:"SessionStart" as const};
    api.handle("claude",start);
    const attach=()=>api.attach(f.id,"claude",start.session,async()=>{});
    await attach();
    const send=()=>JSON.stringify(api.handle("claude",{...start,kind:"UserPromptSubmit"}));
    send();
    if (mode==="compact") api.handle("claude",{...start,compact:true});
    else {
      await api.detach(f.id,"claude",start.session,async()=>{});
      await attach();
    }
    expect(send()).toContain("Keep API");
    api.handle("claude",{...start,kind:"Stop"});
    expect(send()).toContain("Keep API");
    const other=openLocal(f.home,f.home);
    try {
      expect(other.interactive.list()).toEqual([]);
      expect(other.interactive.handle("claude",{...start,kind:"UserPromptSubmit"})).toEqual({});
    } finally {other.close();}
  } finally {f.close();}
});
