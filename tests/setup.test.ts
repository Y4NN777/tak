import {tmpdir} from "node:os";
import {planHooks} from "../src/hosts/hooks.js";
import {it,expect} from "vitest";
import {existsSync,mkdirSync,readFileSync,mkdtempSync,rmSync,writeFileSync,symlinkSync} from "node:fs";
import {join} from "node:path";
import {configure} from "../src/cli/configure.js";
import {diagnostics,initialize} from "../src/cli/setup.js";

it("finds an unrelated tk and installed hosts without running them",async()=>{
  const root=mkdtempSync("/tmp/tak first ");
  const home=mkdtempSync(join(tmpdir(),"tk-private-"));
  try {
    for(const name of ["tk","codex"]) writeFileSync(join(root,name),"#!/bin/sh\nexit 1",{mode:0o700});
    const env={PATH:root,TAK_HOME:home,TAK_CLAUDE_BIN:join(root,"absent")};
    const check=()=>diagnostics(process.execPath,env);
    expect(await check()).toMatchObject({storage:"ready",command:"collision",hosts:{claude:false,codex:true}});
    rmSync(join(root,"tk"));
    symlinkSync(process.execPath,join(root,"tk"));
    expect((await check()).command).toBe("current");
    expect((await diagnostics(process.execPath,{...env,TAK_HOME:join(root,"codex")})).storage).toBe("unavailable");
  } finally {rmSync(home,{recursive:true,force:true});rmSync(root,{recursive:true,force:true});}
});

it.each(["claude","codex"] as const)("plans only missing %s hooks and preserves other settings",agent=>{
  const plan=(text:string)=>planHooks(agent,"/node","/tak's cli",text);
  const existing={env:{key:"unrelated"},hooks:{Stop:[{hooks:[{type:"command",command:"other"}]}]}};
  const first=plan(JSON.stringify(existing));
  expect(first.add).toHaveLength(4);
  expect(JSON.stringify(first.add)).not.toContain("unrelated");
  const after=JSON.parse(first.text);
  expect(after.env).toEqual(existing.env);
  expect(after.hooks.Stop[0]).toEqual(existing.hooks.Stop[0]);
  expect(plan(first.text).add).toHaveLength(0);
  delete after.hooks.SessionEnd;
  expect(plan(JSON.stringify(after)).add.map(a=>a.event)).toEqual(["SessionEnd"]);
  for(const bad of ["[]","null","{","{\"hooks\":null}","{\"hooks\":{\"Stop\":1}}"])
    expect(()=>plan(bad)).toThrow();
});

it.each(["claude","codex"] as const)("reviews, declines and installs %s locally once",async agent=>{
  const root=mkdtempSync("/tmp/tak project ");
  try {
    const target=join(root,agent==="claude"?".claude/settings.local.json":".codex/hooks.json");
    const run=(approve?:()=>Promise<void>)=>configure(root,agent,"/tk",approve);
    expect((await run()).state).toBe("preview");
    await expect(run(async()=>{throw Error("NOT_APPROVED");})).rejects.toThrow("NOT_APPROVED");
    expect(existsSync(target)).toBe(false);
    expect((await run(async()=>{})).state).toBe("installed");
    const before=readFileSync(target,"utf8");
    expect((await run(async()=>{throw Error("unexpected");})).state).toBe("current");
    expect(readFileSync(target,"utf8")).toBe(before);
    writeFileSync(target,"{}");
    await expect(run(async()=>{writeFileSync(target,'{"changed":true}');})).rejects.toThrow("STALE");
    expect(readFileSync(target,"utf8")).toBe('{"changed":true}');
  } finally {rmSync(root,{recursive:true,force:true});}
});

it("refuses redirected host settings",async()=>{
  const root=mkdtempSync("/tmp/tak dir ");
  try {
    mkdirSync(join(root,"elsewhere"));
    symlinkSync("elsewhere",join(root,".claude"));
    await expect(configure(root,"claude","/tk",async()=>{})).rejects.toThrow("UNSAFE");
    expect(existsSync(join(root,"elsewhere/settings.local.json"))).toBe(false);
  } finally {rmSync(root,{recursive:true,force:true});}
});

it("guides manual use, requires a detected host and a separate apply decision",async()=>{
  const root=mkdtempSync("/tmp/tak profile ");
  try {
    const env={PATH:root,TAK_HOME:join(root,"store"),TAK_CLAUDE_BIN:process.execPath};
    const init=(...args:string[])=>initialize(args,process.execPath,root,env,async()=>{throw Error("NOT_APPROVED");});
    expect(await init()).toMatchObject({state:"ready",plans:{claude:{state:"preview"},codex:{state:"preview"}}});
    expect(await init("manual")).toMatchObject({state:"manual"});
    expect(await init("codex","--apply")).toMatchObject({state:"blocked",reason:"HOST_NOT_FOUND"});
    expect(await init("claude","--apply")).toMatchObject({state:"declined"});
    await expect(init("claude","--yes")).rejects.toThrow("Usage");
    expect(existsSync(join(root,".claude"))).toBe(false);
    expect(existsSync(join(root,".codex"))).toBe(false);
  } finally {rmSync(root,{recursive:true,force:true});}
});

it("refuses settings that would lose keys, numeric precision or invalid bytes",async()=>{
  const root=mkdtempSync("/tmp/tak-json-");
  try {
    mkdirSync(join(root,".codex"));
    const file=join(root,".codex/hooks.json");
    for(const data of [Buffer.from('{"a":1,"a":2}'),Buffer.from('{"n":9007199254740993}'),
      Buffer.concat([Buffer.from('{"k":"'),Buffer.from([255]),Buffer.from('"}')])]) {
      writeFileSync(file,data);
      await expect(configure(root,"codex","/tk",async()=>{})).rejects.toThrow("INVALID_HOOK_SETTINGS");
      expect(readFileSync(file)).toEqual(data);
    }
  } finally {rmSync(root,{recursive:true,force:true});}
});

it.each(["claude","codex"] as const)("protects a custom global %s directory",async agent=>{
  const root=mkdtempSync(join(tmpdir(),"tak-global-"));
  try {
    const global=join(root,"."+agent);
    const env={TAK_HOME:join(root,"data"),TAK_CODEX_BIN:process.execPath,TAK_CLAUDE_BIN:process.execPath,
      CODEX_HOME:global,CLAUDE_CONFIG_DIR:global};
    const result=await initialize([agent,"--apply"],process.execPath,root,env,async()=>{});
    expect(result).toMatchObject({state:"blocked",reason:"PROJECT_DIRECTORY_REQUIRED"});
    expect(existsSync(global)).toBe(false);
  } finally {rmSync(root,{recursive:true,force:true});}
});
