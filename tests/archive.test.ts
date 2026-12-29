import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it } from "vitest";

it("packs the documented design files without developer records", async () => {
  const { stdout } = await promisify(execFile)("npm", ["pack", "--ignore-scripts", "--dry-run", "--json"], {
    timeout: 20_000,
  });
  const [report] = JSON.parse(stdout);
  const paths = report.files.map((entry: { path: string }) => entry.path) as string[];
  expect(paths.filter(path => path.startsWith("docs/")).sort()).toEqual([
    "docs/ARCHITECTURE.md", "docs/DESIGN.md", "docs/PROBLEM.md", "docs/SPEC.md",
    "docs/architecture/deployment.c4", "docs/architecture/interactions.c4", "docs/architecture/structure.c4",
  ]);
}, 25_000);
