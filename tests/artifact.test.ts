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

it("does not call private parameter renames or unsupported replacements proven drift", () => {
  expect(inspectApi(before, "export function parse(input:string):number {return +input}").changed).toEqual([]);
  expect(inspectApi(before, "export function parse(s:string) {return +s}"))
    .toEqual({ changed: [], incomplete: true });
  expect(inspectApi(before, "export { parse } from './other'"))
    .toEqual({ changed: [], incomplete: true });
  expect(inspectApi(before, before.replace("s:string", "s?:string")).changed).toEqual(["parse"]);
});

it("S2.1 compares public overloads without treating a wider implementation as API drift", () => {
  const contract = "export function parse(s:string):number; export function parse(s:number):number;";
  const implementation = "export function parse(s:string | number):number {return +s}";
  const a = contract + implementation;
  const b = contract + implementation.replace("string | number", "unknown").replace("+s", "Number(s)");
  expect(inspectApi(a, b)).toEqual({ changed: [], incomplete: false });
  expect(inspectApi(a, b.replace("s:string", "s:boolean")).changed).toEqual(["parse"]);
});
