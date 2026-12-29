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
