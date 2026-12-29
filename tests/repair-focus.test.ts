import { expect,it } from "vitest";
import { mkdirSync,readFileSync,readdirSync,writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareEdit } from "../src/application/edit.js";
import { fixture } from "./turn-fixture.js";
import { Verification } from "../src/application/verification.js";

it.each(["focused","missing","drift","unavailable"])("scopes repairs to a proven failure: %s",async mode=>{
  const f = await fixture();
  try {
    const files = ["keep.ts","fix.ts"];
    for (const file of files) writeFileSync(join(f.dir,file),file);
    const draft = f.m.propose(f.ref,{result:"fix",editableFiles:files,
      criteria:["internal","regression"].map((name,i)=>({
        condition:name,method:"vitest "+name+".test.ts",evidenceScope:"files:"+files[i],
      }))});
    f.m.confirm(draft,draft.digest!);
    const [a,b] = f.m.inspect(f.id).active!.goal.criteria;
    if (mode!=="missing") await f.v.check(f.id,a!.id!,async()=>{});
    await f.v.check(f.id,b!.id!,async()=>{});
    if (mode==="unavailable") {
      const v = new Verification(f.local.knowledge,async()=>({outcome:"unavailable",reason:"timeout"}));
      await v.check(f.id,b!.id!,async()=>{});
    }
    const plan = () => prepareEdit(f.local.knowledge,f.v,f.id,files,true);
    if (mode==="missing" || mode==="unavailable") {
      expect(plan).toThrow("EVIDENCE_REQUIRED");
      return;
    }
    const edit = plan();
    expect(Object.keys(edit.original)).toEqual(["fix.ts"]);
    expect(edit.policy.tests).toHaveLength(2);
    const cwd = join(f.dir,"staging");
    mkdirSync(cwd);
    edit.stage(cwd);
    expect(readdirSync(cwd)).toEqual(["fix.ts"]);
    if (mode==="drift") {
      writeFileSync(join(f.dir,"keep.ts"),"human");
      expect(edit.guard).toThrow();
    } else expect(readFileSync(join(f.dir,"keep.ts"),"utf8")).toBe("keep.ts");
  } finally { f.close(); }
});
