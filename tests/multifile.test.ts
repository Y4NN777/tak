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
