import { spawnSync } from "node:child_process";
import { digest } from "../src/application/missions.js";
import { expect,it } from "vitest";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NativeRun } from "../src/application/native.js";
import { Verification } from "../src/application/verification.js";
import { fixture } from "./turn-fixture.js";
import { openLocal } from "../src/cli/local.js";

it.each(["success","directory","sibling","overlap","partial","other","subset","uncovered","pause","human","extra","failed","drift","lost"])(
  "authorizes a coordinated change once and rechecks every proof on %s",async mode=>{
    const f = await fixture();
    try {
      const files = ["src/left.ts","right.ts"];
      mkdirSync(join(f.dir,"src"));
      const put = (dir:string,file:string,text:string) => writeFileSync(join(dir,file),text);
      for (const file of files) put(f.dir,file,"old");
      const read = () => files.map(file=>readFileSync(join(f.dir,file),"utf8"));
      put(f.dir,"src/unrelated.ts","not shared");
      const draft = f.m.propose(f.ref,{result:"repair",editableFiles:files,
        criteria:["internal","regression"].map((name,i)=>({condition:name,method:"vitest "+name+".test.ts",
          evidenceScope:"files:"+(i===0 && ["directory","sibling"].includes(mode) ? "src" :
            i===0 && mode==="overlap" ? "src,src/left.ts" : files[mode==="uncovered"?0:i])}))});
      const ref = f.m.confirm(draft,draft.digest!);
      const criteria = f.m.inspect(f.id).active!.goal.criteria;
      for (const c of criteria) await f.v.check(f.id,c.id!,async()=>{});
      let checks=0,calls=0,approvals=0;
      const v = new Verification(f.local.knowledge,async()=>{
        checks++;
        if (mode==="drift") put(f.dir,files[1]!,"human");
        return {outcome:mode==="failed" && checks===2?"fail":"pass",reason:"fixture"};
      });
      const runner = new NativeRun(f.local.knowledge,f.local.observations,{
        agent:"claude",executable:"trusted",async start(_,cwd,_signal,targets) {
          calls++;
          expect(targets).toEqual(files);
          expect(readdirSync(cwd).sort()).toEqual(["right.ts","src"]);
          expect(readdirSync(join(cwd,"src"))).toEqual(["left.ts"]);
          if (mode==="sibling") put(f.dir,"src/unrelated.ts","changed");
          put(cwd,files[0]!,"new");
          if (mode!=="partial") put(cwd,files[1]!,"new");
          if (mode==="extra") put(cwd,"extra.ts","bad");
          if (mode==="lost") throw Error("lost");
          if (mode==="human") put(f.dir,files[0]!,"human");
          await Promise.resolve();
          if (mode==="pause") f.local.control.transition(ref,"pause");
          return {session:crypto.randomUUID(),event:crypto.randomUUID(),response:"done"};
        },
      });
      const request = mode==="subset"?files[0]!:mode==="other"?["a.ts","right.ts"]:files;
      const result = runner.work(f.id,request,v,async(action,details)=>{
        approvals++;
        expect(action).toBe("work");
        expect(details).toMatchObject({work:{files}});
      });
      if (["success","directory","overlap","failed"].includes(mode)) {
        const out = await result;
        expect(checks).toBe(2);
        expect(read()).toEqual(["new","new"]);
        expect(Boolean(out.completion)).toBe(mode!=="failed");
        const db = openLocal(f.home,f.dir);
        try {
          expect(db.missions.read(f.id).attempts![0]!.edits?.map(e=>e.file)).toEqual(files);
          expect(db.verification.inspect(f.id).completion).toEqual(out.completion);
        } finally { db.close(); }
      } else {
        await expect(result).rejects.toThrow();
        expect(checks).toBe(mode==="drift"?1:0);
        expect(read()).toEqual(mode==="human"?["human","old"]:mode==="drift"?["new","human"]:["old","old"]);
        if (mode==="lost") {
          expect(v.inspect(f.id).next).toBe("reconcile");
          await expect(runner.work(f.id,files,v,async()=>{})).rejects.toThrow();
        }
      }
      expect(calls).toBe(["subset","other","uncovered"].includes(mode)?0:1);
      expect(approvals).toBe(calls);
    } finally { f.close(); }
  });

it("preserves the baseline and blocks replay after a process exit between replacements",async()=>{
  const f = await fixture();
  try {
    const files = ["a.ts","b.ts"];
    for (const file of files) writeFileSync(join(f.dir,file),"old");
    const draft = f.m.propose(f.ref,{result:"repair",editableFiles:files,criteria:[
      {condition:"both",method:"vitest regression.test.ts",evidenceScope:"files:a.ts,b.ts"},
    ]});
    f.m.confirm(draft,draft.digest!);
    await f.v.check(f.id,f.m.inspect(f.id).active!.goal.criteria[0]!.id!,async()=>{});
    const child = spawnSync(process.execPath,["--import","tsx","--input-type=module","-e",`
      import { openLocal } from "./src/cli/local.ts";
      import { NativeRun } from "./src/application/native.ts";
      import { readFileSync,writeFileSync } from "node:fs";
      const [home,dir,id] = process.argv.slice(1);
      const local = openLocal(home,dir);
      const measure = local.missions.measure;
      local.missions.measure = (...args) => {
        if (readFileSync(dir+"/a.ts","utf8")==="new") process.exit(23);
        return measure(...args);
      };
      const runner = new NativeRun(local.knowledge,local.observations,{
        agent:"codex",executable:"fixture",async start(_,cwd,_signal,paths) {
          for (const file of paths) writeFileSync(cwd+"/"+file,"new");
          return {session:crypto.randomUUID(),event:crypto.randomUUID(),response:"ok"};
        },
      });
      await runner.work(id,["a.ts","b.ts"],local.verification,async()=>{});
    `,f.home,f.dir,f.id],{env:{...process.env,TMPDIR:f.dir},timeout:15000});
    expect(child.status,child.stderr.toString()).toBe(23);
    const db = openLocal(f.home,f.dir);
    try {
      expect(files.map(p=>readFileSync(join(f.dir,p),"utf8"))).toEqual(["new","old"]);
      expect(db.verification.inspect(f.id).next).toBe("reconcile");
      const a = db.missions.read(f.id).attempts![0]!;
      expect(readFileSync(join(f.dir,".tak-edit-"+a.operation,"old0.ts"),"utf8")).toBe("old");
      expect(a.editInputs).toEqual(files.map(file=>({file,before:digest("old")})));
      expect(db.observations.list(f.id)).toHaveLength(0);
    } finally {db.close();}
  } finally {f.close();}
},20000);
