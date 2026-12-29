import { expect, it } from "vitest";
import { receive } from "../src/hosts/native-protocol.js";
import { nativeHost } from "../src/hosts/native.js";

const files = ["/tmp/a.ts","/tmp/src/b.ts"];
const session = crypto.randomUUID();
function codex(groups:string[][]) {
  return [{type:"thread.started",thread_id:session},{type:"turn.started"},
    ...groups.flatMap((paths,i) => ["started","completed"].map(stage => ({
      type:"item."+stage,item:{id:"file"+i,type:"file_change",status:stage==="started"?"in_progress":"completed",
        changes:paths.map(path=>({path,kind:"update"}))},
    }))),
    {type:"item.completed",item:{id:"final",type:"agent_message",text:"done"}},{type:"turn.completed"}]
    .map(e=>JSON.stringify(e)).join("\n");
}
function claude(paths:string[]) {
  return [{type:"system",subtype:"init"},...paths.flatMap((file_path,i)=>[
    {type:"assistant",message:{content:[{type:"tool_use",name:"Edit",id:"u"+i,input:{file_path}}]}},
    {type:"user",message:{content:[{type:"tool_result",tool_use_id:"u"+i}]}},
  ]),{type:"result",uuid:crypto.randomUUID(),is_error:false,result:"done",subtype:"success",permission_denials:[]}]
    .map(e=>JSON.stringify({...e,session_id:session})).join("\n");
}
it.each(["claude","codex"] as const)("requires one update per reviewed path from %s",async agent=>{
  const output = (paths:string[]) => agent==="claude"?claude(paths):codex([paths]);
  const host = nativeHost(agent,"trusted",async()=>({status:0,signal:null,stdout:output(files),stderr:""}));
  expect((await host.start("request","/tmp",new AbortController().signal,["a.ts","src/b.ts"])).session).toBe(session);
  for(const wrong of [files.slice(1),[...files,"/other"],[...files,files[0]!]]) {
    expect(()=>receive(agent,output(wrong),files)).toThrow("INVALID_NATIVE_RECEIPT");
  }
});
it("pairs separate Codex updates and rejects inconsistent completion paths",()=>{
  expect(receive("codex",codex(files.map(f=>[f])),files).session).toBe(session);
  expect(()=>receive("codex",codex([files]).replace(files[0]!,"/other"),files)).toThrow();
});
