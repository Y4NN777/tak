import { expect, it } from "vitest";
import { limits, decide } from "../src/domain/repair.js";

it("requires a finite user-selected budget and repetition threshold",()=>{
  for (const [max,repeat] of [[0,1],[1.5,1],[Infinity,1],[9,2],[3,0],[3,1.5],[2,3]]) {
    expect(()=>limits(max!,repeat!)).toThrow();
  }
  expect(limits(2,2)).toEqual({max:2,repeat:2});
});

it("stops before another dispatch on uncertainty, regression, cycles or exhausted authority",()=>{
  const round = { ...limits(4,2), used:1, equivalent:1, cycle:false, verified:false,
    uncertain:false, regression:false };
  expect(decide(round)).toBe("continue");
  expect(decide({...round,verified:true,used:4})).toBe("verified");
  expect(decide({...round,uncertain:true})).toBe("inconclusive");
  expect(decide({...round,regression:true})).toBe("regression");
  expect(decide({...round,cycle:true})).toBe("cycle");
  expect(decide({...round,equivalent:2})).toBe("repetition-limit");
  expect(decide({...round,used:4})).toBe("budget-exhausted");
});
