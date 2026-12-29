import { it, expect, vi } from "vitest";
import { join } from "node:path";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
import { NativeRun } from "../src/application/native.js";
import { Verification } from "../src/application/verification.js";
import { fixture } from "./turn-fixture.js";

it.each(["success","failure","pause","changed","extra","wrong","denied","pending","assessment-drift","check-drift"])(
  "limits authorized edits and rechecks evidence on %s", async mode => {
    const f = await fixture();
    try {
      const file = "answer.ts";
      const path = join(f.dir,file);
      writeFileSync(path,"original");
      const draft = f.m.propose(f.ref, { result:"Repair", editableFile:file,
        criteria:["internal","regression"].map(name => ({ condition:name,method:"vitest "+name+".test.ts",
          evidenceScope:"files:answer.ts,"+name+".test.ts" })) });
      const ref = f.m.confirm(draft,draft.digest!);
      let edits = 0, checks = 0;
      const v = new Verification(f.local.knowledge,async () => {
        checks++;
        if (mode === "check-drift") writeFileSync(join(f.dir,"regression.test.ts"),"changed");
        return { outcome:mode === "failure" ? "fail" : "pass",reason:"fixture" };
      });
      if (mode !== "pending") await f.v.check(f.id,f.m.inspect(f.id).active!.goal.criteria[1]!.id!,async () => {});
      if (mode === "assessment-drift") {
        const first = v.inspect(f.id);
        vi.spyOn(v,"inspect").mockImplementationOnce(() => {
          writeFileSync(join(f.dir,"regression.test.ts"),"changed");
          return first;
        });
      }
      const run = new NativeRun(f.local.knowledge,f.local.observations,{
        agent:"codex", executable:"trusted", async start(prompt,cwd,_,name) {
          edits++;
          expect(name).toBe(file);
          expect(readdirSync(cwd)).toEqual([file]);
          expect(prompt).toContain("original");
          writeFileSync(join(cwd,file),"fixed");
          await Promise.resolve();
          if (mode === "pause") f.local.control.transition(ref,"pause");
          if (mode === "changed") writeFileSync(path,"human");
          if (mode === "extra") writeFileSync(join(cwd,"other"),"bad");
          return { session:crypto.randomUUID(), event:crypto.randomUUID(),response:"done" };
        },
      });
      const result = run.work(f.id,mode === "wrong" ? "other.ts" : file,v,async action => {
        expect(action).toBe("work");
        if (mode === "denied") throw Error();
      });
      if (mode === "success" || mode === "failure") {
        const { completion } = await result;
        expect(Boolean(completion)).toBe(mode === "success");
        expect(checks).toBe(2);
        expect(readFileSync(path,"utf8")).toBe("fixed");
        expect(f.m.read(f.id).attempts![0]!.edit?.file).toBe(file);
      } else {
        await expect(result).rejects.toThrow();
        expect(checks).toBe(mode === "check-drift" ? 1 : 0);
        if (mode !== "check-drift") expect(readFileSync(path,"utf8")).toBe(mode === "changed" ? "human" : "original");
      }
      expect(edits).toBe(["wrong","pending","assessment-drift","denied"].includes(mode) ? 0 : 1);
    } finally { f.close(); }
  });
