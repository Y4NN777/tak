import { expect, it } from "vitest";
import { fixture } from "./turn-fixture.js";
import { Controller } from "../src/application/controller.js";

const approve = async () => {};
it("S8.2 requires an operation-bound inspected outcome and never refunds or replays", async () => {
  const f = await fixture();
  try {
    let count = 0;
    const c = new Controller(f.local.knowledge, f.local.observations, {
      interruptible: false, refresh: async () => "fixture",
      async start() { count++; return { status: "unknown" }; },
    });
    const cause = await f.stop();
    await c.authorize(f.id, cause, 2, 2, approve);
    await c.send(f.id, cause, approve);
    const op = c.history(f.id)[0]!.operation;
    const proof = { operation: op, session: f.session, outcome: "finished", reference: "counter-1" };
    await expect(c.reconcile(f.id, { ...proof, session: crypto.randomUUID() }, approve)).rejects.toThrow("MISMATCH");
    await expect(c.reconcile(f.id, proof, async () => { throw Error("DENIED"); })).rejects.toThrow("DENIED");
    expect(f.v.inspect(f.id).next).toBe("reconcile");
    await c.reconcile(f.id, proof, approve);
    expect(c.history(f.id)[0]).toMatchObject({ status: "finished", inspection: { reference: "counter-1" } });
    expect(f.v.inspect(f.id).next).toBe("correct");
    expect(f.m.read(f.id).grant).toBeUndefined();
    expect(f.local.control.status(f.id).continuation.used).toBe(1);
    await expect(c.reconcile(f.id, proof, approve)).rejects.toThrow("RESOLVED");
    await expect(c.send(f.id, cause, approve)).rejects.toThrow("DUPLICATE");
    expect(count).toBe(1);
  } finally { f.close(); }
});
