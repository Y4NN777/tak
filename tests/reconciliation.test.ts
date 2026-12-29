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
    await expect(f.v.check(f.id, f.b, approve)).rejects.toThrow("UNRESOLVED");
    expect((await c.restart(f.id, "new")).context).toBeNull();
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

it("keeps the inspected outcome if a late transport receipt disagrees", async () => {
  const f = await fixture();
  try {
    const c = new Controller(f.local.knowledge, f.local.observations, {
      interruptible: false, refresh: async () => "fixture",
      async start({ operation, session }) {
        await new Promise(resolve => setImmediate(resolve));
        await c.reconcile(f.id, { operation, session, outcome: "failed", reference: "audit-2" }, approve);
        return { status: "finished", session, response: "late", event: crypto.randomUUID() };
      },
    });
    await c.send(f.id, await f.stop(), approve);
    expect(c.history(f.id)[0]?.status).toBe("failed");
  } finally { f.close(); }
});

it("S8.2 blocks outgoing context and invalidates saved packets during uncertainty", async () => {
  const f = await fixture();
  try {
    const { contexts, knowledge, observations } = f.local;
    const profile = { recipient: "operator", support: "configured", formats: ["json"] };
    const packet = await contexts.save(f.id, profile, 65536);
    const c = new Controller(knowledge, observations, {
      interruptible: false, refresh: async () => "fixture",
      async start() { return { status: "unknown" }; },
    });
    await c.send(f.id, await f.stop(), approve);
    expect(contexts.read(f.id, packet.id).current).toBe(false);
    await expect(contexts.save(f.id, profile, 65536)).rejects.toThrow("UNRESOLVED_TURN");
    expect(f.local.control.payload(f.id, "local").instruction).toBeNull();
  } finally { f.close(); }
});

it("S7.2 counts inspected failures towards the equivalent retry limit", async () => {
  const f = await fixture();
  try {
    let calls = 0;
    const c = new Controller(f.local.knowledge, f.local.observations, {
      interruptible: false, refresh: async () => "fixture",
      async start() { calls++; return { status: "unknown" }; },
    });
    for (let i = 0; i < 2; i++) {
      await c.send(f.id, await f.stop(), approve);
      const { operation, session } = c.history(f.id)[i]!;
      await c.reconcile(f.id, { operation, session, outcome: "failed", reference: "check-" + i }, approve);
    }
    expect(f.local.control.status(f.id).continuation.reason).toBe("repetition-limit");
    await expect(c.send(f.id, await f.stop(), approve)).rejects.toThrow("REPETITION_LIMIT");
    expect(calls).toBe(2);
  } finally { f.close(); }
});
