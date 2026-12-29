import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

it("builds an installable Claude marketplace with six operator workflows", () => {
  const dir = mkdtempSync(join(tmpdir(), "tak package "));
  try {
    const out = join(dir, "market");
    execFileSync(process.execPath, ["scripts/plugin.mjs","claude",out]);
    const read = (name:string) => readFileSync(join(out,name),"utf8");
    const market = JSON.parse(read(".claude-plugin/marketplace.json"));
    expect(market.plugins).toEqual([{name:"tak",source:"./plugins/tak"}]);
    const root = "plugins/tak/";
    expect(JSON.parse(read(root+".claude-plugin/plugin.json")).name).toBe("tak");
    const actions = {start:"create",inspect:"status",continue:"restart",pause:"pause",verify:"evidence",recover:"recover"};
    expect(readdirSync(join(out,root,"skills")).sort()).toEqual(Object.keys(actions).sort());
    for (const [action, command] of Object.entries(actions)) {
      const skill = read(root+"skills/"+action+"/SKILL.md");
      expect(skill).toContain("name: "+action+"\n");
      expect(skill).toContain("mission "+command);
      expect(skill).toContain("TAK_CLI");
    }
    expect(()=>execFileSync(process.execPath,["scripts/plugin.mjs","claude",out],{stdio:"pipe"})).toThrow();
  } finally { rmSync(dir,{recursive:true}); }
});
