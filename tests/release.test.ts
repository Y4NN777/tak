import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

it("provides a reproducible diagram check for both model sources", () => {
  const script = readFileSync("scripts/diagrams.sh", "utf8");
  expect(script).toContain("likec4@1.62.0");
  expect(script).toContain("@mermaid-js/mermaid-cli@12.2.0");
  execFileSync("bash", ["-n", "scripts/diagrams.sh"]);
});
