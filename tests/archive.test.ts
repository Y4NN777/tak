import { execFile } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { expect, it } from "vitest";

async function packed(cwd = process.cwd()) {
  const { stdout } = await promisify(execFile)("npm", ["pack", "--ignore-scripts", "--dry-run", "--json"], {
    cwd, timeout: 20_000,
  });
  const [report] = JSON.parse(stdout);
  return report.files.map((entry: { path: string }) => entry.path) as string[];
}

it("packs the documented design files without developer records", async () => {
  const paths = await packed();
  expect(paths.filter(path => path.startsWith("docs/")).sort()).toEqual([
    "docs/ARCHITECTURE.md", "docs/DESIGN.md", "docs/PROBLEM.md", "docs/SPEC.md",
    "docs/architecture/deployment.c4", "docs/architecture/interactions.c4", "docs/architecture/structure.c4",
  ]);
}, 25_000);

it("excludes stray files even when npm pack runs without the installation gate", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "tak-pack-"));
  try {
    copyFileSync("package.json", join(cwd, "package.json"));
    const required = ["dist/src/cli/local.js","dist/src/cli/local.js.map","migrations/001_initial.sql","fixtures/expiry/auth.ts"];
    const stray = ["dist/src/developer.log","migrations/notes.txt","fixtures/expiry/state.sqlite"];
    for (const name of [...required,...stray]) {
      mkdirSync(join(cwd,dirname(name)),{recursive:true});
      writeFileSync(join(cwd,name),"fixture");
    }
    expect((await packed(cwd)).sort()).toEqual(["package.json",...required].sort());
  } finally {
    rmSync(cwd,{recursive:true,force:true});
  }
},25_000);
