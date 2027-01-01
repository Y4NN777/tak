import {it,expect} from "vitest";
import {scenario,yes} from "./realign-fixture.js";
import {infer} from "../src/application/isolated.js";
import {existsSync} from "node:fs";

it("discards a late isolated answer after steering and never dispatches it",async()=>{
  const f=await scenario();
  try{
    let calls=0,cwd="";
    const host={agent:"codex" as const,executable:"fixture",start:async(input:string,dir:string)=>{
      calls++;cwd=dir;
      expect(input).toContain("Include unicode");
      await f.steer("New steer");
      return {response:"obsolete",session:"isolated",event:"id"};
    }};
    const result=await infer(f.local.alignmentWindow,f.idRequest,host,yes);
    expect(result.gap).toBe("stale");
    expect(JSON.stringify(result)).not.toContain("obsolete");
    expect(calls).toBe(1);
    expect(existsSync(cwd)).toBe(false);
    expect(f.local.alignmentWindow.status(f.idRequest).state).toBe("prepared");
  }finally{f.close();}
});

it("retains local reconstruction on denial, unavailable host or quota failure",async()=>{
  const f=await scenario();
  try{
    let calls=0;
    const host={agent:"codex" as const,executable:"fixture",start:async()=>{calls++;throw Error("quota");}};
    const a=f.local.alignmentWindow;
    expect((await infer(a,f.idRequest,host,async()=>{throw Error("NOT_APPROVED");})).gap).toBe("declined");
    expect((await infer(a,f.idRequest,{...host,agent:"claude"},yes)).gap).toBe("unsupported");
    expect(calls).toBe(0);
    const failed=await infer(a,f.idRequest,host,yes);
    expect(failed.gap).toBeTruthy();
    expect(failed.local?.prompt).toContain("Include unicode");
    expect(calls).toBe(1);
  }finally{f.close();}
});

it("does not pass ambient secrets or execution controls into the separate host",async()=>{
  const {isolatedHost}=await import("../src/hosts/native.js");
  const {hook}=await import("../src/cli/hook.js");
  const {Readable}=await import("node:stream");
  const host=isolatedHost("codex","fixture",async(_,args,{env})=>{
    expect(env?.TAK_ISOLATED).toBe("1");
    expect(env?.TAK_HOME).toBe("/tmp/example/state");
    expect(env).not.toHaveProperty("OPENAI_API_KEY");
    expect(args).toContain("--ephemeral");
    throw Error("no provider");
  });
  await expect(host.start("test","/tmp/example",new AbortController().signal)).rejects.toThrow("no provider");
  const previous=process.env.TAK_ISOLATED;
  process.env.TAK_ISOLATED="1";
  try{
    const reader=Readable.from(["invalid"]);
    expect(await hook("codex",reader)).toEqual({});
    expect(reader.readableEnded).toBe(false);
  }finally{
    if(previous===undefined) delete process.env.TAK_ISOLATED;
    else process.env.TAK_ISOLATED=previous;
  }
});

it("discards a result after another prompt in the bound session even without a steering label",async()=>{
  const f=await scenario();
  try{
    const result=await infer(f.local.alignmentWindow,f.idRequest,{
      agent:"codex",executable:"fixture",start:async()=>{
        f.submit("changed");
        return {response:"obsolete",session:"isolated",event:"id"};
      }
    },yes);
    expect(result.gap).toBe("stale");
  }finally{f.close();}
});

it("checks revocation before launch and drops revoked material during inference",async()=>{
  for(const before of [true,false]){
    const f=await scenario();
    try{
      let calls=0;
      const revoke=()=>f.local.memory.revoke(f.g,yes);
      const result=await infer(f.local.alignmentWindow,f.idRequest,{
        agent:"codex",executable:"fixture",start:async()=>{
          calls++;
          await revoke();
          return {response:"revoked text",session:"isolated",event:"id"};
        }
      },async()=>{if(before) await revoke();});
      expect(calls).toBe(before?0:1);
      expect(result).toEqual({local:null,gap:"expired-or-revoked"});
    }finally{f.close();}
  }
});
