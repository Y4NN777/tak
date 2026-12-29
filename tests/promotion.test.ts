import {it,expect} from "vitest";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";

it("requires every SPEC check and candidate-specific extension before draft review",()=>{
  const spec=readFileSync("docs/SPEC.md","utf8");
  const run=(input:string)=>execFileSync(process.execPath,["--input-type=module","-e",input],{encoding:"utf8"});
  const ids=run(`import {required} from "./scripts/gate.mjs";console.log(required().join(" "))`).trim().split(" ");
  expect(ids.slice(0,46)).toEqual([...spec.matchAll(/^- \[ \] \*\*(\S+)/gm)].map(m=>m[1]));
  expect(ids).toContain("REL-03");
  expect(ids).toContain("P1-A-codex");
  run(`
    import assert from "node:assert/strict";
    import {required,review} from "./scripts/gate.mjs";
    const id="a".repeat(64);
    const results=required().map(check=>({check,status:"pass",evidence:"log/"+check,candidate:id}));
    const gate=(r)=>review(id,r);
    assert.equal(gate(results),"ready-for-owner-review");
    for(const status of ["unknown","fail","skipped",true]) {
      assert.throws(()=>gate([...results.slice(1),{...results[0],status}]));
    }
    assert.throws(()=>gate(results.slice(1)));
    assert.throws(()=>gate([...results.slice(1),results[1]]));
    for(const change of [{candidate:"b".repeat(64)},{evidence:"  "},{check:"other"}]){
      assert.throws(()=>gate([{...results[0],...change},...results.slice(1)]));
    }
  `);
});

import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

it("locks the local draft to reviewed bytes and makes withdrawal terminal",()=>{
  const dir=mkdtempSync(join(tmpdir(),"draft "));
  const call=(...args:string[])=>execFileSync(process.execPath,["scripts/draft.mjs",...args],{encoding:"utf8",stdio:"pipe"}).trim();
  const sha="a".repeat(40);
  try {
    writeFileSync(join(dir,"tak.zip"),"fixture");
    const id=call("prepare",dir,sha);
    const check=()=>call("review",dir,id);
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(check).toThrow(/has not passed/);
    const path=join(dir,"checks.json");
    const rows=JSON.parse(readFileSync(path,"utf8"));
    for(const row of rows){row.status="pass";row.evidence="test/"+row.check;}
    writeFileSync(path,JSON.stringify(rows));
    expect(check()).toBe("ready-for-owner-review");
    expect(()=>call("review",dir,"0".repeat(64))).toThrow();
    writeFileSync(join(dir,"tak.zip"),"different");
    expect(check).toThrow();
    writeFileSync(join(dir,"tak.zip"),"fixture");
    call("withdraw",dir,id);
    expect(check).toThrow(/withdrawn/);
    expect(()=>call("prepare",dir,sha)).toThrow();
  } finally {rmSync(dir,{recursive:true,force:true});}
});
