import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

const python = spawnSync("python3", ["-c", "import sys; sys.exit(sys.version_info < (3, 11))"]).status === 0;

// Required in CI. Elsewhere Python is optional, since the tk package does not use it.
it.skipIf(!python && !process.env.CI)("passes the session observer suite", () => {
  const run = spawnSync("python3", ["-B", "-m", "unittest", "discover", "-s", "tests"],
    { cwd: "benchmarks/observer", encoding: "utf8", timeout: 60_000 });
  expect(run.status, run.stderr).toBe(0);
  expect(run.stderr).toMatch(/Ran [1-9]\d* tests/);
}, 70_000);
