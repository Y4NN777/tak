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
