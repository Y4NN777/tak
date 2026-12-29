import { expect,it } from "vitest";
import { readFileSync,writeFileSync } from "node:fs";
import { join } from "node:path";
import { fixture } from "./turn-fixture.js";
import { NativeRun } from "../src/application/native.js";
import { Verification } from "../src/application/verification.js";
import { Control } from "../src/application/control.js";
import { openLocal } from "../src/cli/local.js";

it.each(["receipt-gap","changed","verified","regression","inconclusive","cycle","repetition-limit","budget-exhausted","pause","lost","drift"])(
  "honors one repair authorization through %s",async mode=>{
    const f = await fixture();
    const {id,m,dir,local:{knowledge,observations}} = f;
    try {
      const files = ["a.ts","b.ts"];
      for (const file of files) writeFileSync(join(dir,file),"bad");
      const draft = m.propose(f.ref,{result:"fix",editableFiles:files,
        criteria:["internal","regression"].map((name,i)=>({
          condition:name,method:"vitest "+name+".test.ts",evidenceScope:"files:"+files[i],
        }))});
      m.confirm(draft,draft.digest!);
      let turns = 0, approvals = 0;
      const v = new Verification(knowledge,async (_,test)=>{
        const first = test==="internal.test.ts";
        if (mode==="pause" && turns===1 && first) new Control(knowledge).transition({id,head:m.read(id).head},"pause");
        const ok = readFileSync(join(dir,first?"a.ts":"b.ts"),"utf8")==="ok";
        const pass = mode==="regression" && !first ? !turns : ok;
        return {outcome:mode==="inconclusive" && turns ? "unavailable" : pass?"pass":"fail",reason:"fixture", failures:[mode==="changed"?turns:0]};
      });
      for (const c of m.inspect(id).active!.goal.criteria) await v.check(id,c.id!,async()=>{});
      if (mode==="receipt-gap") {
        const complete = v.complete.bind(v);
        v.complete = (...args)=>{
          complete(...args);
          throw Error("lost acknowledgement");
        };
      }
      const run = new NativeRun(knowledge,observations,{agent:"codex",executable:"test",
        async start(prompt,cwd){
          turns++;
          const {source,repair} = JSON.parse(prompt);
          const target = turns===1 || ["cycle","repetition-limit","changed"].includes(mode)?"a.ts":"b.ts";
          expect(Object.keys(source)).toEqual([target]);
          if (turns===2 && mode==="verified") expect(repair.previous[0].file).toBe("a.ts");
          if (mode==="lost") throw Error("lost");
          writeFileSync(join(cwd,target),mode==="cycle" ? turns===1?"new":"bad" :
            mode==="repetition-limit" || mode==="changed" ? String(turns) : "ok");
          return {session:crypto.randomUUID(),event:crypto.randomUUID(),response:"done"};
        }});
      const execute = (max=3)=>run.repair(id,v,max,Math.min(max,2),async(action,details)=>{
        approvals++;
        expect(action).toBe("repair");
        expect(details).toMatchObject({max,files});
        if (mode==="drift") writeFileSync(join(dir,"b.ts"),"human");
      });
      if (mode==="receipt-gap") {
        await expect(execute()).rejects.toThrow("lost acknowledgement");
        expect(new Control(knowledge).status(id)).toMatchObject({
          state:"verified",repair:{reason:"verified",used:2},
        });
        await expect(execute()).rejects.toThrow();
        expect(turns).toBe(2);
        return;
      }
      if (["pause","lost","drift"].includes(mode)) {
        await expect(execute()).rejects.toThrow();
        expect(turns).toBe(mode==="drift"?0:1);
        if (mode!=="drift") expect(new Control(knowledge).status(id)).toMatchObject({
          repair:{used:1,total:1,reason:mode==="pause"?"operator-stop":"unresolved-turn"},
        });
        if (mode==="lost") {
          await expect(execute()).rejects.toThrow();
          expect(turns).toBe(1);
          expect(v.inspect(id).next).toBe("reconcile");
        }
        return;
      }
      const result = await execute(mode==="budget-exhausted"?1:3);
      if (mode==="changed") {
        expect(result.reason).toBe("budget-exhausted");
        expect(turns).toBe(3);
        return;
      }
      expect(result.reason).toBe(mode);
      expect(approvals).toBe(1);
      expect(turns).toBe(["verified","cycle","repetition-limit"].includes(mode)?2:1);
      const other = openLocal(f.home,dir);
      try {
        expect(other.control.status(id)).toMatchObject({
          repair:{run:result.run,total:turns,used:turns,max:result.max,reason:mode},
        });
        const attempts = other.missions.read(id).attempts!;
        expect(attempts.at(-1)?.repair?.reason).toBe(mode);
        for (const a of attempts) {
          expect(a.grant).toBe(result.run);
          expect(a.repair?.checks).toHaveLength(2);
          expect(v.inspect(id).evidence.some(e=>e.id===a.cause && e.outcome==="fail")).toBe(true);
        }
        if (mode==="budget-exhausted") {
          const extension = await execute(1);
          expect(extension.run).not.toBe(result.run);
          expect(extension.reason).toBe("verified");
          expect(approvals).toBe(2);
          expect(other.control.status(id)).toMatchObject({
            repair:{run:extension.run,used:1,total:2,reason:"verified"},
          });
          expect(other.missions.read(id).attempts).toHaveLength(2);
        }
      } finally { other.close(); }
    } finally { f.close(); }
  });
