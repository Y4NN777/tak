// Offline only. Group the 12 original turns of each run before aggregating usage.
import { readFileSync } from "node:fs";
import { schedule, usageRows, verifyRun } from "../dist/benchmarks/long-plan.js";
const ledger=readFileSync(process.argv[2],"utf8").trim().split("\n").map(line=>JSON.parse(line));
for (const [run,{arm}] of schedule.entries()) {
  const rows=ledger.filter(r=>r.run===run);
  const usage=usageRows(rows);
  function sum(group,key) {
    if (!group.length || group.some(r=>!Number.isFinite(r[key]))) return null;
    return group.reduce((n,r)=>n+r[key],0);
  }
  const metrics=(group,keys)=>Object.fromEntries(keys.map(key=>[key,sum(group,key)]));
  const host=agent=>metrics(usage.filter(r=>r.agent===agent),["input","output","cacheRead","cacheWrite","usd"]);
  console.log(JSON.stringify({run,arm,verified:verifyRun(rows),correct:rows.filter(r=>r.ok).length,
    ...metrics(rows,["bytes","prepMs","hostMs","totalMs"]),
    checks:sum(rows.filter(r=>r.before || r.after),"checkMs"),
    first:rows.filter(r=>r.turn%4===1).map(r=>r.ok?r.firstActionMs:null),
    shortBytes:sum(rows.filter(r=>r.mode!=="full"),"bytes"),
    claude:host("claude"),codex:host("codex")}));
}
