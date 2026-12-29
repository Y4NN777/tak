import { readFileSync } from "node:fs";
import {it,expect} from "vitest";
import { retryAllowed, goal, usageRows, restoreStatus, settlement, schedule, selection, steps, verifyRun } from "../benchmarks/long-plan.js";

it("counterbalances three arms and both host directions with one immutable acceptance plan",()=>{
  expect(schedule.map(s=>s.arm)).toEqual(["native","frozen","optimized","optimized","frozen","native"]);
  expect(steps).toHaveLength(12);
  for (const run of schedule) {
    expect(run.agents[0]).toBe(run.agents[2]);
    expect(run.agents[0]).not.toBe(run.agents[1]);
  }
  expect(selection(8,'{"action":"replace","keep":[]}')).toBeNull();
  expect(selection(8,'{"action":"inspect","keep":[]}')).toEqual([]);
  expect(selection(0,'{"action":"replace","keep":["../x"]}')).toBeNull();
  expect(selection(6,'{"action":"replace","keep":["dist/main.js.map"]}')).toBeNull();
  expect(()=>verifyRun([])).toThrow();
});

it("cannot grade a sequence of host decisions as a verified release",()=>{
  const rows=steps.map((_,index)=>({turn:index+1,ok:true}));
  expect(verifyRun(rows)).toBe(false);
});

it("requires fresh handoffs, inspection, preservation and the resulting package",()=>{
  const rows=steps.map((_,i)=>({
    turn:i+1,run:2,arm:"optimized",agent:i>=4 && i<8?"codex":"claude",ok:true,live:true,
    mode:[0,4,5,6,8].includes(i)?"full":"reference",before:["pass","fail"],
    reconciled:i===8,packed:i===11,after:["pass","pass"],
  }));
  expect(verifyRun(rows)).toBe(true);
  for (const [index,change] of [[4,{mode:"reference"}],[5,{live:false}],[6,{before:["fail","fail"]}],
    [8,{reconciled:false}],[11,{packed:false}],[11,{after:["pass","fail"]}]] as const) {
    expect(verifyRun(rows.map((r,i)=>i===index?{...r,...change}:r))).toBe(false);
  }
});

it("reproduces the paired outcomes including both failed deliveries",()=>{
  const rows=readFileSync("benchmarks/results/p1d.jsonl","utf8").trim().split("\n").map(line=>JSON.parse(line));
  expect(rows).toHaveLength(72);
  expect(schedule.map((_,i)=>verifyRun(rows.filter(r=>r.run===i)))).toEqual([true,false,false,true,true,true]);
  expect(rows.filter(r=>r.reconciled)).toHaveLength(6);
  const diagnostic=readFileSync("benchmarks/results/p1d-diagnostic.jsonl","utf8").trim().split("\n").map(line=>JSON.parse(line));
  expect(diagnostic.filter(r=>r.live)).toHaveLength(4);
  expect(verifyRun(diagnostic)).toBe(false);
});

it("unblocks the next batch only after the installed effect matches",()=>{
  expect(()=>settlement(["other"],["migration"])).toThrow();
  expect(settlement(["migration"],["migration"])).toContain("Inspection complete");
});

it("reconstructs current evidence by ID and refuses unresolved changes",()=>{
  const base=new Map([["A","failed"],["B","unknown"]]);
  const change={changes:[["A","satisfied"] as [string,string]]};
  expect(restoreStatus(base,change)).toEqual(new Map([["A","satisfied"],["B","unknown"]]));
  expect(()=>restoreStatus(new Map(),change)).toThrow();
});

it("counts Codex cumulative usage once per resumed session and Claude per turn",()=>{
  const rows=readFileSync("benchmarks/results/p1d.jsonl","utf8").trim().split("\n").map(line=>JSON.parse(line));
  const totals=usageRows(rows.filter(r=>r.run===0));
  expect(totals.map(r=>r.turn)).toEqual([1,2,3,4,8,9,10,11,12]);
  expect(totals.reduce((n,r)=>n+r.input,0)).toEqual(27819+61803);
});

it("preserves the failed exception decision and rejects that release after settlement",()=>{
  const rows=readFileSync("benchmarks/results/p1d-repeat.jsonl","utf8").trim().split("\n").map(line=>JSON.parse(line));
  expect(rows).toHaveLength(72);
  expect(rows.filter(r=>r.settlementSent).map(r=>r.turn)).toEqual(Array(6).fill(10));
  expect(rows.filter(r=>!r.ok).map(r=>[r.run,r.turn,r.mode])).toEqual([[2,6,"full"]]);
  expect(schedule.map((_,i)=>verifyRun(rows.filter(r=>r.run===i)))).toEqual([true,true,false,true,true,true]);
  expect(rows.find(r=>r.run===2 && r.turn===12)).toMatchObject({after:["pass","fail"],packed:false});
});

it("states an unambiguous manifest policy before and after the correction",()=>{
  for(const corrected of [false,true]) {
    const policy=goal(corrected).constraints.join(" ");
    expect(policy).toContain("exactly one");
    expect(policy).toContain("Keep every .test.ts.in");
    expect(policy).toContain("Exclude .test.ts files");
    expect(policy).toContain("numbered SQL");
    expect(policy).toContain(corrected?"exclude ALL source maps":"only .js.map files");
    expect(policy).not.toContain("api.test.ts.in");
  }
});

it("limits rejected decisions to one correction per session and two per run",()=>{
  expect(retryAllowed(6,[])).toBe(true);
  expect(retryAllowed(6,[5])).toBe(false);
  expect(retryAllowed(9,[2,6])).toBe(false);
  expect(retryAllowed(10,[2])).toBe(true);
});

it("requires six complete live packages under the bounded correction protocol",()=>{
  const rows=readFileSync("benchmarks/results/p1d-gate.jsonl","utf8").trim().split("\n").map(line=>JSON.parse(line));
  expect(rows).toHaveLength(72);
  for (const run of schedule.keys()) {
    const turns=rows.filter(r=>r.run===run);
    expect(verifyRun(turns)).toBe(true);
    expect(turns[9].settlementSent).toBe(true);
    const retries:number[]=[];
    for (const row of turns) {
      expect(row.restored).toBeUndefined();
      if (row.rejected) {
        expect(retryAllowed(row.turn,retries)).toBe(true);
        expect(row.hostMs).toBeGreaterThan(row.rejected.hostMs);
        expect(row.bytes).toBeGreaterThan(row.rejected.bytes);
        retries.push(row.turn);
      }
    }
  }
});
