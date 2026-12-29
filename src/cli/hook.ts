import { realpathSync } from "node:fs";
import type { Readable } from "node:stream";
import { decodeHook } from "../hosts/hooks.js";
import type { Agent } from "../ports/native.js";
import { openLocal } from "./local.js";

export async function hook(agent:Agent,input:Readable,home?:string,project=realpathSync(process.cwd())) {
  const timer = setTimeout(() => input.destroy(Error("TIMEOUT")),3000);
  try {
    input.setEncoding("utf8");
    let body = "";
    for await (const chunk of input) {
      body += chunk;
      if (Buffer.byteLength(body)>262144) return {};
    }
    const event = decodeHook(JSON.parse(body),project);
    const local = openLocal(home,project);
    try { return local.interactive.handle(agent,event); }
    finally { local.close(); }
  } catch {
    // Never echo a malformed host payload or interfere with an unrelated session.
    return {};
  } finally { clearTimeout(timer); }
}
