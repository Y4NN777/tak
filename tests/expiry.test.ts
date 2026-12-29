import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { transpile, ModuleKind } from "typescript";
import { inspectApi } from "../src/adapters/artifact.js";
import { goalSchema } from "../src/domain/intent.js";

it("exercises both sides of the synthetic expiry contract and detects drift", () => {
  const read = (name: string) => readFileSync(resolve("fixtures/expiry", name), "utf8");
  const goal = goalSchema.parse(JSON.parse(read("goal.json")));
  expect(goal.criteria).toHaveLength(2);
  const source = read("auth.ts");
  const fixed = source.replace(">=", ">");
  for (const code of [source, fixed]) {
    const api = { active: (_expiry: number, _now: number) => false };
    runInNewContext(transpile(code, { module: ModuleKind.CommonJS }), { exports: api });
    expect(api.active(2, 1)).toBe(true);
    expect(api.active(1, 2)).toBe(false);
    expect(api.active(1, 1)).toBe(code === source);
  }
  expect(inspectApi(source, fixed).changed).toEqual([]);
  expect(inspectApi(source, fixed.replace("active(", "renamed(")).changed).toContain("active");
});

it("keeps intentionally failing tests out of ordinary discovery", () => {
  const dir = resolve("fixtures/expiry");
  const { criteria } = goalSchema.parse(JSON.parse(readFileSync(resolve(dir, "goal.json"), "utf8")));
  for (const { method } of criteria) {
    const path = resolve(dir, method.slice("vitest ".length));
    expect(() => readFileSync(path)).toThrow(/ENOENT/);
    expect(readFileSync(path + ".in", "utf8")).toContain("active(");
  }
});

it("permits the reviewed steps edit without conflicting response formats", () => {
  const goal = goalSchema.parse(JSON.parse(readFileSync("fixtures/expiry/goal.json", "utf8")));
  expect(goal.result).toContain("unless numbered steps are requested");
  expect(goal.criteria[1]?.condition).toBe("Reject expiry at equality.");
});
