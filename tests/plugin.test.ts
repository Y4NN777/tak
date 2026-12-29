import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync, copyFileSync, writeFileSync, symlinkSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

it("builds an installable Claude marketplace with six operator workflows", () => {
  const dir = mkdtempSync(join(tmpdir(), "tak package "));
  try {
    const out = join(dir, "market");
    execFileSync(process.execPath, ["scripts/plugin.mjs","claude",out]);
    const read = (name:string) => readFileSync(join(out,name),"utf8");
    const market = JSON.parse(read(".claude-plugin/marketplace.json"));
    expect(market.plugins).toEqual([{name:"tak",source:"./plugins/tak"}]);
    const root = "plugins/tak/";
    expect(JSON.parse(read(root+".claude-plugin/plugin.json")).name).toBe("tak");
    const actions = {start:"create",inspect:"status",continue:"restart",pause:"pause",verify:"evidence",recover:"recover"};
    expect(readdirSync(join(out,root,"skills")).sort()).toEqual(Object.keys(actions).sort());
    for (const [action, command] of Object.entries(actions)) {
      const skill = read(root+"skills/"+action+"/SKILL.md");
      expect(skill).toContain("name: "+action+"\n");
      expect(skill).toContain("mission "+command);
      expect(skill).toContain("TAK_CLI");
      expect(skill).toContain("disable-model-invocation: true");
      expect(skill).toContain("mission.head");
      expect(skill).toContain("separate terminal");
    }
    expect(()=>execFileSync(process.execPath,["scripts/plugin.mjs","claude",out],{stdio:"pipe"})).toThrow();
  } finally { rmSync(dir,{recursive:true}); }
});

it("routes Claude events through an explicit executable across spaces or stays silent", () => {
  const dir = mkdtempSync(join(tmpdir(),"tak plugin "));
  try {
    const out = join(dir,"market");
    execFileSync(process.execPath,["scripts/plugin.mjs","claude",out]);
    const { hooks } = JSON.parse(readFileSync(join(out,"plugins/tak/hooks/hooks.json"),"utf8"));
    expect(Object.keys(hooks)).toEqual(["SessionStart","UserPromptSubmit","Stop","SessionEnd"]);
    const cli = join(dir,"echo");
    symlinkSync("/bin/echo", cli);
    for (const group of Object.values<any>(hooks)) {
      const {command} = group[0].hooks[0];
      const run = (TAK_CLI:string) => execFileSync("/bin/sh",["-c",command],{
        cwd:dir,env:{TAK_CLI},encoding:"utf8",
      });
      expect(run("tk")).toBe("");
      expect(run("")).toBe("");
      expect(run(cli)).toBe("hook claude core=0.1.0,0.2.0-alpha.1\n");
    }
  } finally { rmSync(dir,{recursive:true}); }
});

it("builds a portable Codex marketplace with matching reviewable hooks", () => {
  const dir = mkdtempSync(join(tmpdir(),"tak local "));
  try {
    const out = join(dir,"repo");
    execFileSync(process.execPath,["scripts/plugin.mjs","codex",out]);
    const read = (name:string) => JSON.parse(readFileSync(join(out,name),"utf8"));
    const [entry] = read(".agents/plugins/marketplace.json").plugins;
    expect(entry.source).toEqual({source:"local",path:"./plugins/tak"});
    expect(read(entry.source.path+"/plugin.json")).toMatchObject({
      name:"tak",$schema:"https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      extensions:{"com.openai":{hooks:"./hooks/hooks.json"}},
    });
    const {hooks} = read(entry.source.path+"/hooks/hooks.json");
    expect(Object.keys(hooks)).toEqual(["SessionStart","UserPromptSubmit","Stop","SessionEnd"]);
    for (const groups of Object.values<any>(hooks)) {
      expect(groups[0].hooks[0].command).toContain('"$TAK_CLI" hook codex core=0.1.0,0.2.0-alpha.1');
    }
    expect(readFileSync(join(out,entry.source.path,"skills/continue/SKILL.md"),"utf8")).toContain("mission restart ID new");
  } finally { rmSync(dir,{recursive:true}); }
});

it("ships only skills and notices beside the portable directory manifest", () => {
  const dir = mkdtempSync(join(tmpdir(),"tak public "));
  try {
    const zip = join(dir,"plugin.zip");
    execFileSync(process.execPath,["scripts/plugin.mjs","directory",zip]);
    const entries = execFileSync("unzip",["-Z1",zip],{encoding:"utf8"}).trim().split("\n");
    expect(entries.sort()).toEqual(["LICENSE","NOTICE","plugin.json","skills/continue/SKILL.md","skills/inspect/SKILL.md","skills/verify/SKILL.md"]);
    const read = (file:string) => execFileSync("unzip",["-p",zip,file],{encoding:"utf8"});
    const manifest = JSON.parse(read("plugin.json"));
    expect(Object.keys(manifest).sort()).toEqual(["$schema","author","description","license","name","version"]);
    expect(manifest.description).toContain("Manual");
    for (const file of entries.filter(n=>n.startsWith("skills/"))) {
      expect(read(file)).toContain("TAK_CLI");
      expect(read(file)).toContain("No automatic");
    }
    expect(()=>execFileSync(process.execPath,["scripts/plugin.mjs","directory",zip],{stdio:"pipe"})).toThrow();
  } finally { rmSync(dir,{recursive:true}); }
});

it("rejects a mismatched plugin before reading input or opening storage", async () => {
  const {runCli} = await import("../src/main.js");
  await expect(runCli(["hook","codex","core=8.8.8,0.2.0-alpha.1"])).rejects.toThrow("INCOMPATIBLE_CORE");
});

it.each(["claude","codex","directory"])("rejects private inputs before emitting %s",target=>{
  const dir=mkdtempSync(join(tmpdir(),"tak review "));
  try {
    mkdirSync(join(dir,"scripts"));
    for(const file of ["scripts/plugin.mjs","scripts/artifacts.mjs","package.json","LICENSE"]) {
      copyFileSync(file,join(dir,file));
    }
    writeFileSync(join(dir,"NOTICE"),"Internal location: /home/example/private");
    expect(()=>execFileSync(process.execPath,["scripts/plugin.mjs",target,"out"],{
      cwd:dir,stdio:"pipe",
    })).toThrow(/Unexpected private material in .*NOTICE/);
    expect(existsSync(join(dir,"out"))).toBe(false);
  } finally {rmSync(dir,{recursive:true});}
});
