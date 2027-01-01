import { realpathSync } from "node:fs";
import type { Readable } from "node:stream";
import { decodeHook } from "../hosts/hooks.js";
import type { Agent } from "../ports/native.js";
import { openLocal } from "./local.js";

export async function hook(agent:Agent,input:Readable,home?:string,project=realpathSync(process.cwd())) {
  if(process.env.TAK_ISOLATED==="1") return {};
  const received=Date.now();
  const timer = setTimeout(() => input.destroy(Error("TIMEOUT")),3000);
  try {
    input.setEncoding("utf8");
    let body = "";
    for await (const chunk of input) {
      body += chunk;
      if (Buffer.byteLength(body)>262144) return {};
    }
    const payload=JSON.parse(body);
    const event = decodeHook(payload,project);
    const local = openLocal(home,project);
    try {
      if(event.kind==="UserPromptSubmit" || event.kind==="Stop"){
        const session=local.interactive.list().find(s=>s.agent===agent && s.session===event.session);
        if(session){
          const prompt=event.kind==="UserPromptSubmit";
          const value=prompt?payload.prompt:payload.last_assistant_message;
          local.memory.ingest(session.generation,prompt?"prompt":"reply",
            value,event.turn,undefined,received,payload.restricted===true);
        }
      }
      return local.interactive.handle(agent,event);
    }
    finally { local.close(); }
  } catch {
    // Never echo a malformed host payload or interfere with an unrelated session.
    return {};
  } finally { clearTimeout(timer); }
}
