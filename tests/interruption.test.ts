import { expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fixture } from "./turn-fixture.js";
import { openLocal } from "../src/cli/local.js";
import { Controller } from "../src/application/controller.js";

it.each(["before", "after"])("S8.2 survives process exit %s the effect without replay", async phase => {
  const f = await fixture();
  try {
    const file = f.dir + "/counter";
    writeFileSync(file, "");
    const cause = await f.stop();
    const child = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
      import { openLocal } from "./src/cli/local.ts";
      import { Controller } from "./src/application/controller.ts";
      import { appendFileSync } from "node:fs";
      const [home, dir, id, cause, phase, file] = process.argv.slice(1);
      const l = openLocal(home, dir);
      const c = new Controller(l.knowledge, l.observations, {
        interruptible: false, refresh: async () => "fixture",
        start() {
          if (phase === "after") appendFileSync(file, "1");
          process.exit(23);
        }
      });
      await c.authorize(id, cause, 2, 2, async () => {});
      await c.send(id, cause, async () => {});
    `, f.home, f.dir, f.id, cause, phase, file]);
    expect(child.status, child.stderr.toString()).toBe(23);
    const l = openLocal(f.home, f.dir);
    try {
      const c = new Controller(l.knowledge, l.observations, {
        interruptible: false, refresh: async () => "fixture",
        start() { writeFileSync(file, "replayed"); throw Error(); },
      });
      await expect(c.send(f.id, await f.stop(), async () => {})).rejects.toThrow("UNRESOLVED");
      expect(readFileSync(file, "utf8")).toBe(phase === "after" ? "1" : "");
      expect(l.control.status(f.id).continuation.used).toBe(1);
      expect(c.history(f.id)[0]).toMatchObject({ status: "unknown", checkpoint: {
        cursor: cause, promptDigest: expect.any(String), criteria: [
          { id: f.a, status: "satisfied" }, { id: f.b, status: "failed" },
        ],
      } });
    } finally { l.close(); }
  } finally { f.close(); }
});
