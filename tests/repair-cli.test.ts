import { expect,it,vi } from "vitest";
import { missionCommand } from "../src/cli/mission.js";
import { fixture } from "./turn-fixture.js";

it.each(["claude","codex"])("validates repair authority before launch on %s",async agent=>{
  const f = await fixture();
  const cwd = process.cwd();
  try {
    process.chdir(f.dir);
    vi.stubEnv("TAK_HOME",f.home);
    const request = ["repair",f.id,agent];
    await expect(missionCommand([...request,"9","1"])).rejects.toThrow("INVALID_LIMIT");
    await expect(missionCommand([...request,"2","1"])).rejects.toThrow("EDIT_NOT_AUTHORIZED");
    expect(f.m.read(f.id).attempts ?? []).toHaveLength(0);
  } finally {
    process.chdir(cwd);
    vi.unstubAllEnvs();
    f.close();
  }
});
