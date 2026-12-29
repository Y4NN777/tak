import { expect, it } from "vitest";
import { measure, telemetry } from "../benchmarks/packaging-run.js";
import { schedule } from "../benchmarks/packaging-task.js";

it("includes Claude cache reads and writes but never double counts Codex cache hits",()=>{
  const data = JSON.stringify({usage:{input_tokens:10,output_tokens:3,cached_input_tokens:7,
    cache_creation_input_tokens:2,cache_read_input_tokens:4},total_cost_usd:0.01});
  expect(telemetry("claude",data)).toMatchObject({input:16,cacheRead:4,cacheWrite:2,output:3,usd:0.01});
  expect(telemetry("codex",data)).toMatchObject({input:10,cacheRead:7,output:3,usd:null});
  expect(telemetry("claude","{}").input).toBeNull();
  expect(telemetry("codex","garbage").output).toBeNull();
});

it("keeps failed dispatches and rejects invalid receipts without exporting output",async()=>{
  const row = schedule()[0]!;
  const failed = await measure(row,async()=>{throw Error("private")});
  expect(failed).toMatchObject({verdict:"incomplete",input:null,output:null});
  const malformed = await measure(row,async(_,args,options)=>{
    expect(args).toContain("--tools");
    expect(options.timeoutMs).toBe(90000);
    return {status:0,signal:null,stdout:JSON.stringify({result:"private",usage:{input_tokens:9,output_tokens:7}}),stderr:""};
  });
  expect(malformed).toMatchObject({verdict:"incomplete",output:7});
  expect(JSON.stringify([failed,malformed])).not.toContain("private");
});
