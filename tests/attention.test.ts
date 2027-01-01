import {it,expect} from "vitest";
import {fixture} from "./turn-fixture.js";
import {openLocal} from "../src/cli/local.js";
import {Controller} from "../src/application/controller.js";
const yes=async()=>{};

it("shows one decision for three reports of the same blocker with links to every source",async()=>{
  const f=await fixture();
  try{
    const {memory,requests,attention}=f.local;
    const {generation}=await memory.start("manual","B",5,[],yes);
    const parts=["First","Second","Third"];
    await memory.add(generation,"prompt",async()=>parts.join(" "));
    const ids=await requests.track(memory.read(generation).events[0]!.id,parts,yes);
    for(const id of ids) await requests.link(id,f.id,yes);
    const rows=attention.view("companion");
    const decisions=rows.filter(r=>r.section==="decision");
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({action:"correct",mission:f.id,requests:ids});
    expect(decisions[0]!.sources).toEqual(expect.arrayContaining([...ids,f.b]));
    expect(decisions[0]!.consequence).toBeTruthy();
    expect(rows[0]!.help).toBeTruthy();
    expect(JSON.stringify(rows)).not.toContain("Third");
    expect(attention.view("observer").every(r=>!r.help)).toBe(true);
    expect(attention.view("coach").some(r=>r.advice)).toBe(true);
    expect(attention.view("supervised").some(r=>r.advice)).toBe(false);
    expect(attention.view("supervised")[0]).toMatchObject({reviewRequired:true,action:"correct"});
    expect(attention.view("observer")[0]).not.toHaveProperty("reviewRequired");
    expect(f.m.read(f.id).grant).toBeUndefined();
    const host=f.local.interactive;
    const start={session:"compact",turn:null,kind:"SessionStart" as const};
    host.handle("codex",start);
    await host.attach(f.id,"codex",start.session,yes);
    host.handle("codex",{...start,compact:true});
    const gaps=attention.view().filter(r=>r.action==="confirm-resumption");
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.requests).toEqual(ids);
    expect(gaps[0]!.sources).toEqual(expect.arrayContaining(ids.map(id=>requests.show(id).events[0]!.id)));
    const other=openLocal(f.home,f.dir+"-copy");
    try{expect(other.attention.view()).toEqual([]);}finally{other.close();}
  }finally{f.close();}
});

it("puts uncertain effects ahead of decisions, delegation and information after restart",async()=>{
  const f=await fixture();
  try{
    const m=f.m;
    m.prepare("Awaiting operator decision");
    const draft=m.propose(m.prepare("Independent work"),{result:"Other",criteria:[
      {condition:"test",method:"vitest regression.test.ts",evidenceScope:"files:regression.test.ts"}]});
    const linked=m.link(m.confirm(draft,draft.digest!),crypto.randomUUID());
    const stop=await f.local.observations.append(linked.id,{schemaVersion:1,kind:"claude-result",intentRevision:1,
      result:{type:"result",session_id:m.read(linked.id).sessions![0],uuid:crypto.randomUUID(),is_error:false,result:"ok"}});
    const c=new Controller(f.local.knowledge,f.local.observations,{interruptible:false,refresh:async()=>"host",
      start:async()=>({status:"unknown"})});
    await c.authorize(linked.id,stop.id,2,2,yes,300);
    await c.send(f.id,await f.stop(),yes);
    f.local.control.transition(m.inspect(f.id),"pause");
    const other=openLocal(f.home,f.dir);
    try{
      const rows=other.attention.view();
      expect(rows[0]).toMatchObject({action:"reconcile",section:"decision",mission:f.id,hostStop:"unsupported"});
      expect(rows[0]!.sources).toContain(c.history(f.id)[0]!.operation);
      const delegated=rows.find(r=>r.section==="delegated")!;
      expect(delegated).toMatchObject({mission:linked.id,remainingTurns:2});
      expect(delegated.deadline).toBeGreaterThan(Date.now());
      expect(other.attention.view("supervised").filter(r=>r.section!=="decision").every(r=>!("reviewRequired" in r))).toBe(true);
      expect(rows[1]!.action).toBe("review-goal");
      expect(m.read(linked.id).grant).toBeDefined();
      expect(c.history(linked.id)).toEqual([]);
      await c.send(linked.id,stop.id,async()=>{throw Error("unexpected");});
      expect(c.history(linked.id)).toHaveLength(1);
    }finally{other.close();}
  }finally{f.close();}
});

it("does not ask for a duplicate check while the first is running",async()=>{
  const f=await fixture();
  try{
    const {Verification}=await import("../src/application/verification.js");
    let action:string|undefined;
    const v=new Verification(f.local.knowledge,async()=>{
      action=f.local.attention.view()[0]?.action;
      return {outcome:"fail",reason:"fixture"};
    });
    await v.check(f.id,f.b,yes);
    expect(action).toBe("check-pending");
    expect(f.local.attention.view()[0]!.action).toBe("correct");
  }finally{f.close();}
});
