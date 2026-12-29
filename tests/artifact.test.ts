import { it, expect } from "vitest";
import { inspectApi } from "../src/adapters/artifact.js";

const before = "export function parse(s:string): number {return +s}";
it("S2.1 compares public function contracts independently of implementations", () => {
  expect(inspectApi(before, "function helper(){} export function parse(s: string):number { return 42 }"))
    .toEqual({ changed: [], incomplete: false });
  expect(inspectApi(before, before.replace("string", "boolean")).changed).toEqual(["parse"]);
  expect(inspectApi(before, "function parse() {}").changed).toEqual(["parse"]);
  expect(inspectApi("", before).changed).toEqual(["parse"]);
});

it("reports unsupported exports and refuses invalid syntax as evidence", () => {
  expect(inspectApi("", "export const x = 1").incomplete).toBe(true);
  expect(inspectApi("", "export function f() {}")).toEqual({ changed: [], incomplete: true });
  expect(() => inspectApi(before, "export function (")).toThrow("INVALID_ARTIFACT");
});
