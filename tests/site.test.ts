import {expect,it} from "vitest";
import {copyFileSync,mkdtempSync,readFileSync,readdirSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";

it("publishes only the standalone HTML without invoking the Next.js adapter",()=>{
  const config=readFileSync("netlify.toml","utf8");
  expect(config).toContain('NETLIFY_NEXT_PLUGIN_SKIP = "true"');
  expect(config).toContain('base = "site"');
  expect(config).toContain('publish = "public"');
  const work=mkdtempSync(join(tmpdir(),"tak site "));
  try {
    copyFileSync("site/index.html",join(work,"index.html"));
    copyFileSync("package.json",join(work,"unrelated.json"));
    const command=config.match(/^  command = "([^"]+)"$/m)?.[1];
    expect(command).toBe("test -s index.html && mkdir -p public && cp index.html public/");
    execFileSync("sh",["-ec",command!],{cwd:work});
    expect(readdirSync(join(work,"public"))).toEqual(["index.html"]);
    expect(readFileSync(join(work,"public/index.html"),"utf8")).toEqual(readFileSync("site/index.html","utf8"));
  } finally {rmSync(work,{recursive:true,force:true});}
});
