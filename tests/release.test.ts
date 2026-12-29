import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

it("provides a reproducible diagram check for both model sources", () => {
  const script = readFileSync("scripts/diagrams.sh", "utf8");
  expect(script).toContain("likec4@1.62.0");
  expect(script).toContain("@mermaid-js/mermaid-cli@12.2.0");
  execFileSync("bash", ["-n", "scripts/diagrams.sh"]);
});

it("ships one candidate guide with executable walkthrough blocks",()=>{
  const guide=readFileSync("docs/GETTING_STARTED.md","utf8");
  expect(readFileSync("scripts/release.mjs","utf8")).toContain("docs/GETTING_STARTED.md");
  expect(guide).toContain('npm uninstall --prefix "${prefix:?}"');
  expect(guide).toContain("NOT_APPROVED");
  expect(guide).toContain("No model call is needed for the manual handoff");
  const blocks=[...guide.matchAll(/```bash\n([\s\S]*?)```/g)];
  expect(blocks.length).toBeGreaterThan(4);
  expect(guide).toContain("hostStop");
  expect(blocks.filter(([,body])=>body?.trim()==="check_pair")).toHaveLength(3);
  for(const [,block] of blocks) execFileSync("bash",["-n"],{input:block!});
  for(const phrase of ["mission complete","mission restart","mission forget","plugin uninstall","plugin remove","/issues"]) {
    expect(guide).toContain(phrase);
  }
});
