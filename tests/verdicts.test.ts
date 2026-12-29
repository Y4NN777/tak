import { expect, it } from "vitest";
import { method, verdict } from "../src/domain/verification.js";

it("S5.1 recognizes explicit judgments and exact Vitest files only", () => {
  expect(method("human")).toEqual({ kind: "human" });
  expect(method("vitest tests/api.test.ts")).toEqual({ kind: "vitest", file: "tests/api.test.ts" });
  for (const m of ["npm test", "human yes", "vitest ../a.test.ts", "vitest --help", "agent"]) {
    expect(method(m).kind).toBe("unsupported");
  }
});

it("S5.3 keeps conflicts independent of ordering and uncertainty distinct from failure", () => {
  expect(verdict([])).toBe("unknown");
  expect(verdict(["unavailable"])).toBe("unknown");
  expect(verdict(["pass", "pass"])).toBe("satisfied");
  expect(verdict(["fail", "unavailable"])).toBe("failed");
  expect(verdict(["pass", "fail"])).toBe("contested");
  expect(verdict(["fail", "pass"])).toBe("contested");
});

it("does not certify a previously green check when the current rerun is unavailable", () => {
  expect(verdict(["pass", "unavailable"])).toBe("unknown");
  expect(verdict(["unavailable", "pass"])).toBe("satisfied");
  expect(verdict(["pass", "fail", "unavailable"])).toBe("contested");
});
