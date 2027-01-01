import {expect,it} from "vitest";
import {readFileSync} from "node:fs";

it("checks main on PRs and pushes, with the two protected job names",()=>{
  const workflow=readFileSync(".github/workflows/quality.yml","utf8");
  for(const event of ["pull_request","push"])
    expect(workflow).toContain(event+":\n    branches: [main]");
  expect(workflow).toContain('node-version: ["22.20.0", "24"]');
  expect(workflow).toContain('name: quality (Node ${{ matrix.node-version }})');
});
