import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { nativeHost } from "../src/hosts/native.js";
import { runCommand, type CommandRunner, CommandError } from "../src/hosts/claude-code.js";
import { material, schedule, score, type Run } from "./packaging-task.js";

const count = (n:unknown) => typeof n==="number" && Number.isSafeInteger(n) && n>=0 ? n : null;
export function telemetry(agent:Run["agent"],stdout:string) {
  const claude = agent==="claude";
  let frame;
  try { frame = JSON.parse(claude ? stdout : stdout.trim().split("\n").at(-1)!); }
  catch { frame = null; }
  const u = frame?.usage;
  const direct = count(u?.input_tokens);
  const cacheRead = count(claude ? u?.cache_read_input_tokens : u?.cached_input_tokens);
  const cacheWrite = claude ? count(u?.cache_creation_input_tokens) : null;
  const input = claude ? direct===null || cacheRead===null || cacheWrite===null ?
    null : direct+cacheRead+cacheWrite : direct;
  const usd = claude && Number.isFinite(frame?.total_cost_usd) && frame.total_cost_usd>=0 ? frame.total_cost_usd : null;
  const models = claude ? Object.keys(frame?.modelUsage ?? {}).filter(m=>/^claude-[\w.-]{1,80}$/.test(m)) : [];
  return {input,cacheRead,cacheWrite,output:count(u?.output_tokens),usd,models};
}

const requested = {claude:"sonnet",codex:"gpt-6.3-astra"};
const binaries = {claude:process.env.TAK_CLAUDE_BIN ?? "claude",codex:process.env.TAK_CODEX_BIN ?? "codex"};
const elapsed = (start:number)=>Number((performance.now()-start).toFixed(2));

export async function measure(row:Run,runner:CommandRunner=runCommand) {
  const {agent,arm,task} = row;
  let usage = telemetry(agent,"");
  const start = performance.now();
  let prepMs=0, hostMs=0, checkMs=0, bytes=0, mandatory=false;
  let phase = "prepare";
  let dispatched = false;
  const metrics = ()=>({agent,arm,task:task.name,requested:requested[agent],mandatory,bytes,
    dispatched,prepMs,hostMs,checkMs,totalMs:elapsed(start),...usage});
  try {
    const payload = await material(row);
    mandatory = payload.mandatory;
    bytes = Buffer.byteLength(payload.prompt);
    prepMs = elapsed(start);
    const cwd = await mkdtemp(join(tmpdir(),"tak-host-"));
    let response;
    try {
      const host = nativeHost(agent,binaries[agent],async(bin,args,options)=>{
        dispatched = true;
        const reply = await runner(bin,["--model",requested[agent],...args],options);
        usage = telemetry(agent,reply.stdout);
        if (reply.status!==0) phase = "exit";
        return reply;
      });
      phase = "receipt";
      const hostStart = performance.now();
      try {
        response = (await host.start(payload.prompt,cwd,new AbortController().signal)).response;
      } finally { hostMs = elapsed(hostStart); }
    } finally { await rm(cwd,{recursive:true,force:true}); }
    phase = "check";
    const checkStart = performance.now();
    const outcome = await score(task,response);
    checkMs = elapsed(checkStart);
    return {...metrics(),...outcome};
  } catch (err) {
    return {...metrics(),verdict:"incomplete",reason:err instanceof CommandError ? err.code : phase};
  }
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  if (process.argv.length!==3 || process.argv[2]!=="--live-16") throw Error("Approval required for 16 real requests");
  for (const row of schedule()) console.log(JSON.stringify(await measure(row)));
}
