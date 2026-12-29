import { z } from "zod";
import type { Agent } from "../ports/native.js";

const events = ["SessionStart","UserPromptSubmit","Stop","SessionEnd"] as const;
export const routingId = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const envelope = z.object({
  session_id:routingId, hook_event_name:z.enum(events), cwd:z.string(),
  source:z.string().optional(), agent_id:z.null().optional(), turn_id:routingId.nullish(),
});

export function decodeHook(input: unknown, project: string) {
  const data = envelope.parse(input);
  if (data.cwd !== project) throw Error("PROJECT_MISMATCH");
  return { ...(data.hook_event_name === "SessionStart" && data.source === "compact" && {compact:true}),
    session:data.session_id, kind:data.hook_event_name, turn:data.turn_id ?? null };
}

export function settings(agent: Agent, node: string, cli: string) {
  const quote = (s:string) => "'" + s.replaceAll("'","'\\''") + "'";
  const command = [quote(node),quote(cli),"hook",agent].join(" ");
  return { hooks:Object.fromEntries(events.map(event => [event,[{ hooks:[{type:"command",command,timeout:event === "SessionEnd" ? 3 : 5}] }]])) };
}
