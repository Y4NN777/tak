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

function object(value:unknown):asserts value is Record<string,unknown> {
  if(!value || typeof value!=="object" || Array.isArray(value)) throw Error("INVALID_HOOK_SETTINGS");
}

export function planHooks(agent:Agent,node:string,cli:string,source:string) {
  let config:unknown;
  try { config=JSON.parse(source); } catch { throw Error("INVALID_HOOK_SETTINGS"); }
  // Refuse rewrites that could drop duplicate keys or round unrelated numbers.
  const compact=source.replace(/"(?:[^"\\]|\\.)*"|\s+/g,token=>token.startsWith('"')?token:"");
  if(JSON.stringify(config)!==compact) throw Error("INVALID_HOOK_SETTINGS");
  object(config);
  const hooks=config.hooks===undefined ? {} : config.hooks;
  object(hooks);
  const add=[];
  const present:string[]=[];
  for(const [event,groups] of Object.entries(settings(agent,node,cli).hooks)) {
    const group=groups[0]!;
    const command=group.hooks[0]!.command;
    const current=hooks[event]===undefined ? [] : hooks[event];
    if(!Array.isArray(current)) throw Error("INVALID_HOOK_SETTINGS");
    let found=false;
    for(const entry of current) {
      object(entry);
      if(!Array.isArray(entry.hooks)) throw Error("INVALID_HOOK_SETTINGS");
      for(const action of entry.hooks) {
        object(action);
        if(typeof action.command!=="string") continue;
        if(action.command===command && action.type==="command" && !entry.matcher && !found) found=true;
        else if(action.command.trimEnd().endsWith(" hook "+agent)) throw Error("CONFLICTING_TAK_HOOK");
      }
    }
    if(found) present.push(event);
    else {
      hooks[event]=[...current,group];
      add.push({event,group});
    }
  }
  config.hooks=hooks;
  return {add,present,text:JSON.stringify(config,null,2)+"\n"};
}
