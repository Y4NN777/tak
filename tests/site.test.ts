import {expect,it} from "vitest";
import {readFileSync,readdirSync} from "node:fs";

it("serves the standalone Tak page without shipping the checkout or CLI",()=>{
  const config=readFileSync("netlify.toml","utf8").trim();
  expect(config).toBe('[build]\n  base = "site"\n  publish = "."\n  command = "test -s index.html"');
  expect(readdirSync("site")).toEqual(["index.html"]);
  expect(readFileSync("site/index.html","utf8")).toContain("<title>Tak");
});
