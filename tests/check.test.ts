import { expect, it } from "vitest";
import { classify, runVitest } from "../src/adapters/check.js";

const file = "/repo/tests/a.test.ts";
function report(status: string, message = "") {
  return { success: status === "passed", numTotalTests: 1, numFailedTests: status === "failed" ? 1 : 0,
    numPassedTests: status === "passed" ? 1 : 0, numFailedTestSuites: status === "passed" ? 0 : 1,
    testResults: [{ name: file, status, assertionResults: [{ status, failureMessages: [message] }] }] };
}
it("S5.2 requires exact file, complete coverage, structured result and matching exit", () => {
  expect(classify(report("passed"), 0, file).outcome).toBe("pass");
  expect(classify(report("failed", "AssertionError: expected 2"), 1, file).outcome).toBe("fail");
  for (const data of [{ success: true }, report("pending"), { ...report("passed"), numTotalTests: 2 }]) {
    expect(classify(data, 0, file).outcome).toBe("unavailable");
  }
  expect(classify(report("passed"), 1, file).outcome).toBe("unavailable");
  expect(classify(report("passed"), 0, file + "x").outcome).toBe("unavailable");
  expect(classify(report("failed", "Cannot find module x"), 1, file).outcome).toBe("unavailable");
  expect(classify(report("failed", "Test timed out"), 1, file).outcome).toBe("unavailable");
});
it("distinguishes a missing runner from a failed check", async () => {
  expect((await runVitest("/missing", "api.test.ts")).outcome).toBe("unavailable");
});

it("categorizes dependency failures and rejects incomplete or contradictory success reports", () => {
  const zero = { ...report("failed"), numTotalTests: 0, numFailedTests: 0,
    testResults: [{ name: file, status: "failed", assertionResults: [], message: "Cannot find package 'example'" }] };
  expect(classify(zero, 1, file)).toMatchObject({ outcome: "unavailable", reason: "missing-dependency" });
  expect(classify({ ...report("passed"), numPendingTests: 1 }, 0, file).outcome).toBe("unavailable");
  expect(classify({ ...report("passed"), snapshot: { failure: true } }, 0, file).outcome).toBe("unavailable");
});

it("identifies failing assertions by position without exporting messages",()=>{
  const data = report("failed","AssertionError: private value");
  data.testResults[0]!.assertionResults.unshift({status:"passed",failureMessages:[]});
  const failure = classify({...data,numPassedTests:1,numTotalTests:2},1,file);
  expect(failure).toMatchObject({outcome:"fail", failures:[1]});
  expect(JSON.stringify(failure)).not.toContain("private");
});
