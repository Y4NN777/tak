import {expect,it} from "vitest";
import {readFileSync} from "node:fs";

it("ships scalable Tak artwork and raster images at their advertised sizes",()=>{
  for(const name of ["mark","logo","logo-dark","mono","favicon"]){
    const svg=readFileSync("site/assets/"+name+".svg","utf8");
    expect(svg).toContain("viewBox=");
    expect(svg).not.toMatch(/<script|<image|<text|href=/);
  }
  for(const [name,w,h] of [["share",1200,630],["apple-touch-icon",180,180],["avatar",512,512]] as const){
    const png=readFileSync("site/assets/"+name+".png");
    expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([w,h]);
  }
});

it("uses the unboxed transparent mark as the favicon on both pages",()=>{
  const svg=readFileSync("site/assets/favicon.svg","utf8");
  expect(svg).not.toMatch(/<rect|background/i);
  expect(svg).toBe(readFileSync("site/assets/mark.svg","utf8"));
  for(const page of ["index","brand"])
    expect(readFileSync("site/"+page+".html","utf8")).toContain('rel="icon" href="assets/favicon.svg?v=2"');
});
