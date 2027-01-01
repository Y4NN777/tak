import {it,expect} from "vitest";
import {fixture} from "./turn-fixture.js";
import {openLocal} from "../src/cli/local.js";
import {requestCommand} from "../src/cli/request.js";

const yes=async()=>{};
it("carries two histories through a host switch and sends only the selected goal",async()=>{
  const f=await fixture();
  try{
    const {interactive,memory}=f.local;
    const parts=["Fix parsing.","Other request.","Question?"];
    const start={session:"origin",turn:null,kind:"SessionStart" as const};
    interactive.handle("claude",start);
    const key=interactive.list()[0]!.generation;
    await memory.start(key,"B",5,[],yes);
    memory.ingest(key,"prompt",parts.join(" "),null);
    const prompt=memory.read(key).events[0]!;
    const draft=f.m.propose(f.m.prepare("Other request."),{result:"Other private goal",
      criteria:[{condition:"Review",method:"human",evidenceScope:"files:internal.test.ts"}]});
    const second=f.m.confirm(draft,draft.digest!).id;
    const run=(args:string[])=>requestCommand(f.local.requests,args,yes,async()=>JSON.stringify(parts));
    const [a,b]=await run(["track",prompt.id,"--split"]) as string[];
    await run(["link",a!,f.id]);
    await run(["link",b!,second]);
    const before=await run(["list"]);
    interactive.handle("claude",{...start,kind:"SessionEnd"});
    const next=openLocal(f.home,f.dir);
    try{
      const host=next.interactive;
      const event={...start,session:"target"};
      host.handle("codex",event);
      expect(await requestCommand(next.requests,["list"],yes)).toEqual(before);
      const submit={...event,kind:"UserPromptSubmit" as const};
      expect(host.handle("codex",submit)).toEqual({});
      await host.attach(f.id,"codex","target",yes);
      await expect(host.attach(second,"codex","target",yes)).rejects.toThrow();
      const delivery=JSON.stringify(host.handle("codex",submit));
      expect(delivery).toContain("Fix parsing");
      expect(delivery).not.toMatch(/Other private|Other request|Question/);
      expect(next.requests.list().filter(r=>r.open)).toHaveLength(3);
    }finally{next.close();}
  }finally{f.close();}
});

it("does not accept invalid splits or command-line prompt text",async()=>{
  const f=await fixture();
  try{
    for(const input of ["raw secret","{}","[]","[42]"])
      await expect(requestCommand(f.local.requests,["track","entry","--split"],yes,async()=>input))
        .rejects.toThrow("INVALID_SPLIT");
    await expect(requestCommand(f.local.requests,["track","entry","private"],yes)).rejects.toThrow("INVALID_REQUEST");
  }finally{f.close();}
});
