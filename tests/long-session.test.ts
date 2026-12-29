import {it,expect} from "vitest";
import { schedule, selection, steps, verifyRun } from "../benchmarks/long-plan.js";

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
