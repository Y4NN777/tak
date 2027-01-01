import {it,expect} from "vitest";
import { plan, projectEvent } from "../src/domain/memory.js";

it("uses explicit fields with deny precedence and no ambient permission",()=>{
  expect(plan("A",[],[])).toEqual([]);
  expect(plan("D",["prompt","reply"],["reply"])).toEqual(["prompt"]);
  expect(()=>plan("D",["draft"],[])).toThrow();
  expect(()=>plan("B",["reply"],[])).toThrow();
  expect(plan("C",[],["reply"])).not.toContain("reply");
});

it("derives B feedback without preserving quotations or arbitrary host data",()=>{
  const event=projectEvent(plan("B",[],[]),"reply","I need details? privateWords");
  expect(event).toMatchObject({field:"summary",coverage:"observed"});
  expect(JSON.stringify(event)).not.toContain("privateWords");
  expect(projectEvent(["prompt"],"reply","privateWords")).toEqual({field:"reply",coverage:"denied"});
  expect(projectEvent(["reply"],"reply",undefined).coverage).toBe("unavailable");
});

it.each(["Bearer secretX","API_KEY=hidden","password: hidden","ghp_12345678901234567890123456",
  "-----BEGIN PRIVATE KEY-----","sk-ant-testsecret12345","a".repeat(8193)])("drops unsafe input before deriving any content %#",value=>{
  for(const field of ["prompt","reply"] as const)
    expect(projectEvent([field],field,value)).toEqual({field,coverage:"filtered"});
});
