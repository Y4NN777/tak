import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { schedule } from "./packaging-task.js";

const measured = z.number().nonnegative();
const count = z.int().nonnegative().nullable();
const row = z.strictObject({
  agent:z.enum(["codex","claude"]),arm:z.enum(["native","json","markdown","toon"]),task:z.string(),
  requested:z.string().min(1),models:z.array(z.string()),mandatory:z.boolean(),dispatched:z.boolean(),
  bytes:z.int().nonnegative(),prepMs:measured,hostMs:measured,checkMs:measured,totalMs:measured,
  input:count,cacheRead:count,cacheWrite:count,output:count,usd:measured.nullable(),
  revision:z.boolean().optional(),private:z.boolean().optional(),exact:z.boolean().optional(),packed:z.boolean().optional(),
  verdict:z.enum(["pass","fail","incomplete"]),reason:z.string().optional(),
});
type Entry = z.infer<typeof row>;

function aggregate(group:Entry[]) {
  const {agent,arm} = group[0]!;
  const sum = (key:"input"|"output"|"usd"|"prepMs"|"hostMs"|"checkMs"|"totalMs") =>
    group.some(r=>r[key]===null) ? null : Number(group.reduce((s,r)=>s+r[key]!,0).toFixed(8));
  const input = sum("input"), output = sum("output");
  return {agent,arm,pass:group.filter(r=>r.verdict==="pass").length,
    fail:group.filter(r=>r.verdict==="fail").length,incomplete:group.filter(r=>r.verdict==="incomplete").length,
    mandatory:group.filter(r=>r.mandatory).length,input,output,tokens:input===null||output===null?null:input+output,
    usd:sum("usd"),prepMs:sum("prepMs"),hostMs:sum("hostMs"),checkMs:sum("checkMs"),totalMs:sum("totalMs")};
}

export function summarize(data:unknown) {
  const plan = schedule();
  const rows = z.array(row).length(plan.length).parse(data);
  const models = new Map<string,string>();
  const groups = new Map<string,Entry[]>();
  for (const [i,r] of rows.entries()) {
    const {agent,task,arm} = plan[i]!;
    if (r.agent!==agent || r.task!==task.name || r.arm!==arm) throw Error("UNMATCHED_RUN");
    const matches = (key:string,value:string)=>{
      if (models.has(key) && models.get(key)!==value) throw Error("MODEL_CHANGED");
      models.set(key,value);
    };
    matches(agent,r.requested);
    if (r.verdict!=="incomplete") {
      if (!r.dispatched || !r.mandatory || !r.bytes ||
          [r.revision,r.private,r.exact,r.packed].includes(undefined)) throw Error("UNCHECKED_OUTCOME");
    }
    if (r.prepMs+r.hostMs+r.checkMs>r.totalMs+0.03) throw Error("INVALID_TIME");
    if (r.models.length || r.verdict!=="incomplete") matches(agent+"-reported",JSON.stringify([...r.models].sort()));
    if (r.input!==null && (r.cacheRead??0)+(r.cacheWrite??0)>r.input) throw Error("INVALID_USAGE");
    const success = r.mandatory && r.dispatched && r.revision && r.private && r.exact && r.packed;
    if ((r.verdict==="pass")!==Boolean(success) ||
        (r.verdict==="incomplete")!==Boolean(r.reason)) throw Error("INVALID_VERDICT");
    const key = agent+"/"+arm;
    groups.set(key,[...groups.get(key)??[],r]);
  }
  return [...groups.values()].map(aggregate);
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const rows = readFileSync(0,"utf8").trim().split("\n").map(line=>JSON.parse(line));
  console.table(summarize(rows));
}
