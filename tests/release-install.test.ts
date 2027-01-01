import {expect,it} from "vitest";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";

it("builds three inspected packages from HEAD outside the project",()=>{
  const temp=mkdtempSync(join(tmpdir(),"tak external "));
  try {
    const kit=join(temp,"tak");
    const output=join(kit,"core");
    const zip=join(temp,"kit.zip");
    const build=JSON.parse(readFileSync("package.json","utf8")).scripts["build:artifacts"];
    expect(build).toContain("git diff --quiet HEAD");
    execFileSync("npm",["run","build:kit","--",zip],{timeout:110000});
    execFileSync("unzip",["-q",zip,"-d",temp]);
    execFileSync("sha256sum",["-c","SHA256SUMS"],{cwd:kit});
    const guide=readFileSync(join(kit,"START_HERE.md"),"utf8");
    expect(guide).toEqual(readFileSync("docs/GETTING_STARTED.md","utf8"));
    expect(readFileSync(join(kit,"FEEDBACK.md"),"utf8")).toContain("undocumented");
    expect(guide).toContain("tak-directory.zip");
    for (const host of ["claude","codex"]) {
      expect(readFileSync(join(kit,host,"plugins/tak/hooks/hooks.json"),"utf8")).toContain("hook "+host);
    }
    expect(execFileSync("unzip",["-Z1",join(kit,"tak-directory.zip")],{encoding:"utf8"})).not.toContain("hooks/");
    const release=JSON.parse(readFileSync(join(output,"release.json"),"utf8"));
    expect(release.revision).toBe(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim());
    expect(release.packages).toHaveLength(3);
    expect(guide).toContain(release.packages[0].file);
    const readme=execFileSync("tar",["-xOzf",join(output,release.packages[0].file),"package/README.md"],{encoding:"utf8"});
    expect(readme).toEqual(guide);
    const report=JSON.parse(execFileSync(process.execPath,["scripts/verify-release.mjs",output],{encoding:"utf8",timeout:65000}));
    expect(report).toEqual({revision:release.revision,schema:11,hosts:["claude","codex"],firstUse:["claude","codex"],reviewedHooks:["claude","codex"],
      runtime:{platform:"linux",arch:process.arch,node:process.version,sqlite:expect.stringMatching(/^3\./),
        binding:"linux-"+process.arch+".node",cleanProfile:true,missingBindingBlocked:true}});
    for (const entry of release.packages) {
      const members=execFileSync("tar",["-tzf",join(output,entry.file)],{encoding:"utf8"});
      expect(members).not.toMatch(/\.map$|sqlite$|^package\/(docs|tests|node_modules)\//m);
      expect(members).toContain("package/LICENSE");
      if(entry.host) expect(members).not.toContain("dist/");
    }
    const verify=()=>execFileSync(process.execPath,["scripts/verify-release.mjs",output],{stdio:"pipe",timeout:5000});
    const index=join(output,"release.json");
    const other=structuredClone(release);
    other.packages[1].revision="0".repeat(40);
    writeFileSync(index,JSON.stringify(other));
    expect(verify).toThrow(/AssertionError/);
    writeFileSync(index,JSON.stringify(release));
    writeFileSync(join(output,release.packages[2].file),"changed");
    expect(verify).toThrow(/AssertionError/);
  } finally {rmSync(temp,{recursive:true,force:true});}
},120000);
