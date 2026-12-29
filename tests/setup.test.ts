import {planHooks} from "../src/hosts/hooks.js";
import {it,expect} from "vitest";
import {mkdtempSync,rmSync,writeFileSync,symlinkSync} from "node:fs";
import {join} from "node:path";
import {diagnostics} from "../src/cli/setup.js";

it("finds an unrelated tk and installed hosts without running them",async()=>{
  const root=mkdtempSync("/tmp/tak first ");
  try {
    for(const name of ["tk","codex"]) writeFileSync(join(root,name),"#!/bin/sh\nexit 1",{mode:0o700});
    const home=join(root,"private");
    const env={PATH:root,TAK_HOME:home,TAK_CLAUDE_BIN:join(root,"absent")};
    const check=()=>diagnostics(process.execPath,env);
    expect(await check()).toMatchObject({storage:"ready",command:"collision",hosts:{claude:false,codex:true}});
    rmSync(join(root,"tk"));
    symlinkSync(process.execPath,join(root,"tk"));
    expect((await check()).command).toBe("current");
    expect((await diagnostics(process.execPath,{...env,TAK_HOME:join(root,"codex")})).storage).toBe("unavailable");
  } finally {rmSync(root,{recursive:true,force:true});}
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
