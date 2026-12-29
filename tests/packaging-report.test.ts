import { readFileSync } from "node:fs";
import { expect,it } from "vitest";
import { schedule } from "../benchmarks/packaging-task.js";
import { summarize } from "../benchmarks/packaging-report.js";

function matrix() {
  return schedule().map(({agent,arm,task})=>({
    agent,arm,task:task.name,requested:"fixture",models:[],mandatory:true,dispatched:true,
    input:12,cacheRead:8,cacheWrite:null,output:5,usd:null,bytes:100,
    prepMs:1,hostMs:10,checkMs:2,totalMs:14,revision:true,private:true,exact:true,packed:true,verdict:"pass",
  }));
}

it("rejects omissions, duplicates, model switches, impossible cache totals and false passes",()=>{
  const rows = matrix();
  expect(()=>summarize(rows.slice(1))).toThrow();
  expect(()=>summarize([rows[1],...rows.slice(1)])).toThrow();
  for (const patch of [{requested:"different"},{packed:false},{mandatory:false},{input:-1},{cacheRead:13},{response:"raw"}]) {
    expect(()=>summarize([{...rows[0],...patch},...rows.slice(1)])).toThrow();
  }
});

it("reports incomplete work and propagates missing measurements",()=>{
  const rows = matrix();
  const first = {...rows[0],verdict:"incomplete",packed:false,input:null,reason:"TIMEOUT"};
  const report = summarize([first,...rows.slice(1)]);
  expect(report).toHaveLength(8);
  expect(report[0]).toMatchObject({agent:"claude",arm:"native",pass:1,incomplete:1,input:null,output:10,usd:null,totalMs:28});
  expect(report[1]).toMatchObject({pass:2,input:24,output:10,tokens:34});
});

it("blocks unsupported negative judgments, impossible time and mixed model provenance",()=>{
  const rows = matrix();
  for (const patch of [
    {verdict:"fail",dispatched:false,packed:false},
    {verdict:"fail",packed:false,revision:undefined},
    {verdict:"pass",totalMs:1},
    {verdict:"pass",models:["claude-test"]},
    {verdict:"pass",bytes:0},
    {verdict:"pass",cacheRead:12,cacheWrite:2},
  ]) expect(()=>summarize([{...rows[0],...patch},...rows.slice(1)])).toThrow();
});

it("recomputes every arm from the checked-in P1-C run ledger",()=>{
  const data = readFileSync("benchmarks/results/p1c.jsonl","utf8").trim().split("\n").map(line=>JSON.parse(line));
  const groups = summarize(data);
  expect(groups).toHaveLength(8);
  for (const group of groups) {
    expect(group.pass+group.fail+group.incomplete).toBe(2);
    expect(group.mandatory).toBe(2);
  }
});
