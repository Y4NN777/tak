import { expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

it("checks archive membership before installing the tarball", () => {
  const cwd = mkdtempSync(join(tmpdir(), "tak-package-"));
  try {
    const files = ["src/main.ts", "src/cli/local.ts", "migrations/001_initial.sql", "fixtures/expiry/auth.ts"];
    for (const file of files) {
      mkdirSync(join(cwd, file, ".."), { recursive: true });
      writeFileSync(join(cwd, file), "");
    }
    writeFileSync(join(cwd,"package.json"),JSON.stringify({files:["docs/DESIGN.md"], bin:{tk:"dist/src/main.js"}}));
    execFileSync("git",["init","-q"],{cwd});
    execFileSync("git",["add","."],{cwd});
    const expected = ["package.json","README.md","LICENSE","NOTICE","docs/DESIGN.md","migrations/001_initial.sql","fixtures/expiry/auth.ts",
      "dist/src/main.js","dist/src/main.js.map","dist/src/cli/local.js","dist/src/cli/local.js.map"];
    const check = (paths:string[]) => spawnSync(process.execPath,[resolve("scripts/check-package.mjs")],{
      cwd, input:paths.map(path=>"package/"+path+"\n").join(""),encoding:"utf8",timeout:5000,
    });
    expect(check(expected).status).toBe(0);
    for (const bad of ["docs/ai-usage/review.md","dist/src/stale.js","fixtures/expiry/state.sqlite","migrations/local.log","README.md"]) {
      const result = check([...expected,bad]);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(bad);
    }
    for (const missing of expected) {
      const result = check(expected.filter(path=>path!==missing));
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(missing);
    }
  } finally {
    rmSync(cwd,{recursive:true,force:true});
  }
},20_000);
