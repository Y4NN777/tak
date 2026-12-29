import { expect, it } from "vitest";
import { nativeHost } from "../src/hosts/native.js";

const session = crypto.randomUUID();
const path = "/scratch/auth.ts";
const answer = { type: "item.completed", item: { type: "agent_message", id: "b", text: "done" }};
const thread = { type: "thread.started", thread_id: session };
const turn = { type: "turn.started" }, end = { type: "turn.completed" };
const edit = (file: string, start = false) => ({
  type: start ? "item.started" : "item.completed", item: { id: "a", type: "file_change",
    status: start ? "in_progress" : "completed", changes: [{ path: file, kind: "update" }] },
});

function run(agent: "claude" | "codex", events: unknown[]) {
  const host = nativeHost(agent,"trusted",async (_,args) => {
    expect(args).toContain(agent === "claude" ? "Read,Edit" : "workspace-write");
    return { stdout: events.map(e => JSON.stringify(e)).join("\n"), stderr:"", status:0, signal:null };
  });
  return host.start("prompt","/scratch",new AbortController().signal,"auth.ts");
}

it("requires matched Codex file updates without commands or extra paths", async () => {
  const events = [thread,turn,edit(path,true),edit(path),answer,end];
  expect((await run("codex",events)).response).toBe("done");
  for (const change of [[], [edit(path)], [edit(path,true),edit("/other")],
    [edit(path,true),edit(path),{ type:"item.completed",item:{ type:"command_execution" } }]]) {
    await expect(run("codex",[thread,turn,...change,answer,end])).rejects.toThrow("INVALID_NATIVE_RECEIPT");
  }
});

it("checks Claude tool scope, paired results and permission denials", async () => {
  const init = { type:"system",subtype:"init" };
  const use = (name:string) => ({ type:"assistant",message:{content:[
    { type:"tool_use", name, id:name, input:{file_path:path} },
  ]}});
  const result = (id:string) => ({ type:"user",message:{content:[{type:"tool_result",tool_use_id:id}]}});
  const done = {type:"result",subtype:"success",uuid:crypto.randomUUID(),is_error:false,result:"ok",permission_denials:[]};
  const frames = (events:unknown[]) => events.map(e => ({session_id:session,...e as object}));
  const pair = [use("Edit"),result("Edit")];
  expect((await run("claude",frames([init,use("Read"),result("Read"),...pair,done]))).response).toBe("ok");
  for (const events of [[init,...pair,{...done,permission_denials:[{}]}],[init,use("Edit"),done],
    [init,use("Bash"),result("Bash"),...pair,done],[init,done]]) {
    await expect(run("claude",frames(events))).rejects.toThrow("INVALID_NATIVE_RECEIPT");
  }
});

it("accepts only a matched Codex exec envelope around one checked file change",async()=>{
  const call=(type:string,id="exec1",tool="exec")=>({type,item:{type:"tool_call",id,tool}});
  const open=call("item.started"), close=call("item.completed");
  const pair=[edit(path,true),edit(path)];
  const receipt=(frames:unknown[])=>run("codex",[thread,turn,...frames,answer,end]);
  expect((await receipt([open,...pair,close])).response).toBe("done");
  for(const frames of [
    [open,close,...pair], [open,...pair], [...pair,close], [open,...pair,call("item.completed","other")],
    [open,...pair,call("item.completed","exec1","shell")], [open,...pair,close,open,close],
    [open,edit("/other",true),edit("/other"),close],
    [open,edit(path,true),close,edit(path)],
    [open,{type:"item.completed",item:{type:"command_execution"}},...pair,close],
    [open,{...pair[0],item:{...pair[0]!.item,status:"failed"}},edit(path),close],
  ]) await expect(receipt(frames)).rejects.toThrow("INVALID_NATIVE_RECEIPT");
});
