import {expect,it} from "vitest";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";

it("builds three inspected packages from HEAD outside the project",()=>{
  const temp=mkdtempSync(join(tmpdir(),"tak external "));
  try {
    const output=join(temp,"bundles");
    execFileSync(process.execPath,["scripts/release.mjs",output],{timeout:110000});
    const release=JSON.parse(readFileSync(join(output,"release.json"),"utf8"));
    expect(release.revision).toBe(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim());
    expect(release.packages).toHaveLength(3);
    for (const entry of release.packages) {
      const members=execFileSync("tar",["-tzf",join(output,entry.file)],{encoding:"utf8"});
      expect(members).not.toMatch(/\.map$|sqlite$|^package\/(docs|tests|node_modules)\//m);
      expect(members).toContain("package/LICENSE");
      if(entry.host) expect(members).not.toContain("dist/");
    }
  } finally {rmSync(temp,{recursive:true,force:true});}
},120000);
