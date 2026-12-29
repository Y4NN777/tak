import { mkdtempSync, lstatSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { runCommand, CommandError } from "../hosts/claude-code.js";
import { method } from "../domain/verification.js";
import { digest } from "../application/missions.js";

const report = z.object({
  success: z.boolean(), numTotalTests: z.int().nonnegative(), numPassedTests: z.int().nonnegative(),
  numFailedTests: z.int().nonnegative(), numFailedTestSuites: z.int().nonnegative(),
  numPendingTests: z.int().optional(), numTodoTests: z.int().optional(),
  snapshot: z.object({ failure: z.boolean() }).optional(),
  testResults: z.tuple([z.object({
    name: z.string(), message: z.string().optional(), status: z.string(), assertionResults: z.array(z.object({
      status: z.string(), failureMessages: z.array(z.string()),
    })),
  })]),
});

const unavailable = (reason: string) => ({ outcome: "unavailable" as const, reason });

export function classify(input: unknown, exit: number | null, file: string) {
  const parsed = report.safeParse(input);
  if (!parsed.success) return unavailable("invalid-report");
  const r = parsed.data;
  const [suite] = r.testResults;
  const tests = suite.assertionResults;
  if (exit !== 0 && suite.name === file && [suite.message, ...tests.flatMap(t => t.failureMessages)]
    .some(m => m && /Cannot find (module|package)|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND/i.test(m))) {
    return unavailable("missing-dependency");
  }
  if (!tests.length || r.numPendingTests || r.numTodoTests || r.snapshot?.failure) return unavailable("coverage");
  if (suite.name !== file || tests.length !== r.numTotalTests) return unavailable("coverage");
  const failed = tests.filter(t => t.status === "failed");
  const passed = tests.filter(t => t.status === "passed");
  if (passed.length !== r.numPassedTests || failed.length !== r.numFailedTests ||
      passed.length + failed.length !== tests.length) return unavailable("coverage");
  if (exit === 0 && r.success && suite.status === "passed" && !r.numFailedTestSuites && !failed.length) {
    return { outcome: "pass" as const, reason: "all-passed" };
  }
  if (exit === 1 && !r.success && suite.status === "failed" && r.numFailedTestSuites &&
      failed.some(t => t.failureMessages.some(m => /^AssertionError\b/.test(m)))) {
    const failures = tests.flatMap((test,index)=>test.status==="failed" ? [index] : []);
    return { outcome: "fail" as const, reason: "assertion", failures };
  }
  return unavailable("check-error");
}

// Only the trusted operator may authorize execution of a project's runner and tests.
export async function runVitest(root: string, file: string) {
  if (method("vitest " + file).kind !== "vitest") throw Error("INVALID_METHOD");
  const directory = mkdtempSync(join(tmpdir(), "tak-check-"));
  const output = join(directory, "result.json");
  try {
    const runner = join(root, "node_modules/vitest/vitest.mjs");
    if (!lstatSync(runner).isFile()) return unavailable("missing-runner");
    const { status } = await runCommand(process.execPath,
      [runner, "run", file, "--reporter=json", "--outputFile=" + output], { cwd: root, timeoutMs: 90_000 });
    const stat = lstatSync(output);
    if (!stat.isFile() || stat.size > 1_048_576) return unavailable("invalid-report");
    const body = readFileSync(output, "utf8");
    return { ...classify(JSON.parse(body), status, join(root, file)), exit: status, report: digest(body) };
  } catch (error) {
    return unavailable(error instanceof CommandError ? error.code : "missing-runner-or-report");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
