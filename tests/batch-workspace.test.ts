import { expect, it } from "vitest";
import { goalSchema } from "../src/domain/intent.js";

it("requires two to eight different explicit source paths and preserves the legacy form", () => {
  const goal = { result:"fix", criteria:[{condition:"test",method:"vitest a.test.ts"}] };
  const files = ["src/api/auth.ts","policy.ts"];
  expect(goalSchema.parse({...goal,editableFiles:files}).editableFiles).toEqual(files);
  expect(goalSchema.parse({...goal,editableFile:"auth.ts"}).editableFile).toBe("auth.ts");
  for (const editableFiles of [[],["a.ts"],["a.ts","a.ts"],Array.from({length:9},(_,i)=>"a"+i+".ts"),
    ...["../a.ts","a.test.ts","/x.ts","lib/../a.ts","node_modules/a.ts","src/.git/x.ts","tests/a.ts"].map(p=>[p,"b.ts"])]) {
    expect(goalSchema.safeParse({...goal,editableFiles}).success).toBe(false);
  }
  expect(goalSchema.safeParse({...goal,editableFiles:files,editableFile:"a.ts"}).success).toBe(false);
});

import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { batch } from "../src/adapters/batch.js";

it.each(["success","partial","extra","link","race","human","stale"])("checks the whole tree and handles %s",mode=>{
  const dir = mkdtempSync(join(tmpdir(),"batch-"));
  const root = join(dir,"project"), scratch = join(dir,"scratch");
  const files = ["a.ts","lib/b.ts"];
  const put = (name:string,text:string) => writeFileSync(join(root,name),text);
  try {
    mkdirSync(join(root,"lib"),{recursive:true});
    mkdirSync(scratch);
    for (const path of files) put(path,"old");
    const workspace = batch(root,files);
    workspace.stage(scratch);
    writeFileSync(join(scratch,"a.ts"),"new");
    if (mode!=="partial") writeFileSync(join(scratch,"lib/b.ts"),"new");
    if (mode==="extra") writeFileSync(join(scratch,"lib/c.ts"),"other");
    if (mode==="link") {
      rmSync(join(scratch,"lib"),{recursive:true});
      symlinkSync(join(root,"lib"),join(scratch,"lib"));
    }
    if (mode==="stale") put("lib/b.ts","human");
    const apply = () => workspace.apply(scratch,crypto.randomUUID(),()=>{
      if (readFileSync(join(root,"a.ts"),"utf8")==="new" && ["race","human"].includes(mode)) {
        if (mode==="human") put("a.ts","human");
        put("lib/b.ts","human");
      }
    });
    if (mode==="success") {
      expect(apply()).toHaveLength(2);
      workspace.finish();
    } else expect(apply).toThrow();
    const result = files.map(path=>readFileSync(join(root,path),"utf8"));
    expect(result).toEqual(mode==="success"?["new","new"]:mode==="human"?["human","human"]:
      ["race","stale"].includes(mode)?["old","human"]:["old","old"]);
    if (mode!=="human") expect(readdirSync(root).sort()).toEqual(["a.ts","lib"]);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

it("never publishes staged bytes that differ from the reviewed host result",()=>{
  const dir = mkdtempSync(join(tmpdir(),"changed-stage-"));
  try {
    const scratch = join(dir,"scratch");
    mkdirSync(scratch);
    const paths = ["a.ts","b.ts"];
    for (const name of paths) writeFileSync(join(dir,name),"old");
    const workspace = batch(dir,paths);
    workspace.stage(scratch);
    for (const name of paths) writeFileSync(join(scratch,name),"new");
    const operation = crypto.randomUUID();
    expect(()=>workspace.apply(scratch,operation,()=>{
      writeFileSync(join(dir,".tak-edit-"+operation,"new1.ts"),"changed");
    })).toThrow();
    expect(paths.map(p=>readFileSync(join(dir,p),"utf8"))).toEqual(["old","old"]);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
