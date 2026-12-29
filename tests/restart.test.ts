import { expect, it } from "vitest";
import { fixture } from "./turn-fixture.js";
import { openLocal } from "../src/cli/local.js";
import { Controller } from "../src/application/controller.js";
import { unlinkSync } from "node:fs";

it("S8.1 S8.3 reopens current work with a native option or a clean handoff", async () => {
  const f = await fixture();
  const l = openLocal(f.home, f.dir);
  try {
    const cause = await f.stop();
    unlinkSync(f.dir + "/regression.test.ts");
    let sends = 0;
    const c = new Controller(l.knowledge, l.observations, {
      refresh: async () => "fixture", interruptible: false,
      start() { sends++; throw Error(); },
    });
    for (const mode of ["native", "new"]) {
      const view = await c.restart(f.id, mode);
      expect(view.observations.map(o => o.id)).toContain(cause);
      expect(view.historyRestored).toBe(false);
      expect(view.session).toBe(mode === "native" ? f.session : null);
      expect(view.context).toMatchObject({ goal: { constraints: ["Keep API"] },
        pending: [{ id: f.b }], preserve: [f.a] });
      expect(view.status.continuation.used).toBe(0);
    }
    l.control.transition(f.ref, "pause");
    expect((await c.restart(f.id, "new")).context).toBeNull();
    expect(sends).toBe(0);
  } finally { l.close(); f.close(); }
});

it("withholds handoff while a material revision awaits review", async () => {
  const f = await fixture();
  try {
    f.m.propose(f.ref, { ...f.m.inspect(f.id).active!.goal, constraints: ["Review new scope"] });
    const c = new Controller(f.local.knowledge, f.local.observations, {
      refresh: async () => null, interruptible: false, start() { throw Error(); },
    });
    expect((await c.restart(f.id, "new")).context).toBeNull();
  } finally { f.close(); }
});
