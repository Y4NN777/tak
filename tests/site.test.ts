import {expect,it} from "vitest";
import {copyFileSync,cpSync,mkdtempSync,readFileSync,readdirSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";

it("publishes only the two Relay pages and brand artwork without invoking the Next.js adapter",()=>{
  const config=readFileSync("netlify.toml","utf8");
  expect(config).toContain('NETLIFY_NEXT_PLUGIN_SKIP = "true"');
  expect(config).toContain('base = "site"');
  expect(config).toContain('publish = "public"');
  const work=mkdtempSync(join(tmpdir(),"tak site "));
  try {
    copyFileSync("site/index.html",join(work,"index.html"));
    copyFileSync("site/brand.html",join(work,"brand.html"));
    cpSync("site/assets",join(work,"assets"),{recursive:true});
    copyFileSync("package.json",join(work,"unrelated.json"));
    const command=config.match(/^  command = "([^"]+)"$/m)?.[1];
    expect(command).toBe("mkdir -p public/assets && cp index.html brand.html public/ && cp assets/*.svg assets/*.png public/assets/");
    execFileSync("sh",["-ec",command!],{cwd:work});
    expect(readdirSync(join(work,"public")).sort()).toEqual(["assets","brand.html","index.html"]);
    expect(readdirSync(join(work,"public/assets")).sort()).toEqual(readdirSync("site/assets").sort());
    expect(readFileSync(join(work,"public/index.html"),"utf8")).toEqual(readFileSync("site/index.html","utf8"));
  } finally {rmSync(work,{recursive:true,force:true});}
});

it("makes the mission, operator choices and evidence accessible from Relay",()=>{
  const page=readFileSync("site/index.html","utf8");
  for(const name of ["track","workflow","mission-film"])
    expect(page).toContain('id="'+name+'"');
  for(const name of ["logo.svg","favicon.svg","share.png","apple-touch-icon.png"])
    expect(page).toContain("assets/"+name);
  expect(page).toContain('href="brand.html"');
  expect(page).toContain("Simulation");
  expect(page).not.toMatch(/<script[^>]+src=|fetch\(|localStorage/);
});

it("keeps public documentation links on the permanent trunk",()=>{
  const page=readFileSync("site/index.html","utf8");
  expect(page).toContain("Y4NN777/tak/blob/main/docs/CLI.md");
  expect(page).not.toContain("/develop/");
});

it("presents an automatic mission example with a static alternative and honest scope",()=>{
  const page=readFileSync("site/index.html","utf8");
  const film=page.split('id="mission-film"')[1]?.split("</section>")[0];
  expect(film).toBeDefined();
  expect(film).not.toMatch(/<button|<dialog/);
  expect(page).toContain("prefers-reduced-motion");
  expect(page).toContain("requestAnimationFrame");
  expect(page).toContain("TODO.md#resume-here");
  expect(page).toContain("Linux preview");
});
