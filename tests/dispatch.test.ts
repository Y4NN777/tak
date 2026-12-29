import { expect, it } from "vitest";
import { Controller } from "../src/application/controller.js";
import type { TurnHost } from "../src/ports/turn.js";
import { openLocal } from "../src/cli/local.js";
import { fixture } from "./turn-fixture.js";

const approve = async () => {};
function fake(start?: TurnHost["start"]): TurnHost {
  return { refresh: async () => "fixture", interruptible: false,
    start: start ?? (async ({ session }) => ({
      status: "finished", session, event: crypto.randomUUID(), response: "Advice",
    })) };
}
function controller(local: ReturnType<typeof openLocal>, host = fake()) {
  return new Controller(local.knowledge, local.observations, host);
}

it("S4.2 binds assisted approval to an edited turn, preserving one receipt across restart", async () => {
  const f = await fixture();
  const other = openLocal(f.home, f.dir);
  try {
    const cause = await f.stop();
    let approved = "", calls = 0;
    const c = controller(f.local, fake(async ({ session, prompt }) => {
      calls++;
      expect(prompt).toBe(approved);
      expect(controller(other).history(f.id)[0]?.status).toBe("unknown");
      return { status: "finished", session, event: "reply", response: "ok" };
    }));
    await expect(c.send(f.id, cause, async () => { throw Error("DENIED"); })).rejects.toThrow("DENIED");
    expect(c.history(f.id)).toEqual([]);
    const result = await c.send(f.id, cause, async (_, details) => {
      approved = details.plan.prompt;
      expect(approved).toContain("numbered steps");
    }, "steps");
    expect(result).toMatchObject({ status: "finished", response: "ok" });
    await expect(controller(other).send(f.id, cause, approve)).rejects.toThrow("DUPLICATE");
    expect(calls).toBe(1);
    expect(JSON.stringify(c.history(f.id))).not.toContain("Keep API");
  } finally { other.close(); f.close(); }
});

it("S4.3 uses manual handoff on capability loss and never retries ambiguous effects", async () => {
  const f = await fixture();
  try {
    const cause = await f.stop();
    let calls = 0;
    const host = fake(async () => { calls++; throw Error("lost"); });
    const manual = controller(f.local, { ...host, refresh: async () => null });
    expect(await manual.send(f.id, cause, approve)).toMatchObject({ status: "manual", dispatched: false });
    expect(manual.history(f.id)).toEqual([]);
    const c = controller(f.local, host);
    expect(await c.send(f.id, cause, approve)).toMatchObject({ status: "unknown" });
    await expect(c.send(f.id, await f.stop(), approve)).rejects.toThrow("UNRESOLVED");
    expect(calls).toBe(1);
  } finally { f.close(); }
});

it("S7.1 authorizes a finite session budget once and requires explicit extension across restart", async () => {
  const f = await fixture();
  const other = openLocal(f.home, f.dir);
  try {
    const c = controller(f.local);
    const trigger = await f.stop();
    const noPrompt = async () => { throw Error("unexpected approval"); };
    await expect(c.authorize(f.id, trigger, 0, 4, approve)).rejects.toThrow("LIMIT");
    await expect(c.authorize(f.id, trigger, 2, 4, noPrompt)).rejects.toThrow("unexpected approval");
    await c.authorize(f.id, trigger, 2, 4, approve);
    await c.send(f.id, trigger, noPrompt);
    const reopened = controller(other);
    await reopened.send(f.id, await f.stop(c.history(f.id).at(-1)!.event), noPrompt);
    const third = await f.stop(c.history(f.id).at(-1)!.event);
    await expect(reopened.send(f.id, third, noPrompt)).rejects.toThrow("BUDGET_EXHAUSTED");
    expect(other.control.status(f.id).continuation).toMatchObject({ used: 2, limit: 2, reason: "budget-exhausted" });
    await reopened.authorize(f.id, third, 1, 4, approve);
    await reopened.send(f.id, third, noPrompt);
    expect(f.local.control.status(f.id).continuation.used).toBe(3);
  } finally { other.close(); f.close(); }
});

it("S7.2 stops equivalent retries but admits a materially changed failing input", async () => {
  const f = await fixture();
  try {
    const c = controller(f.local);
    const first = await f.stop();
    await c.authorize(f.id, first, 4, 2, approve);
    await c.send(f.id, first, approve);
    await c.send(f.id, await f.stop(c.history(f.id).at(-1)!.event), approve);
    const third = await f.stop(c.history(f.id).at(-1)!.event);
    await expect(c.send(f.id, third, approve)).rejects.toThrow("REPETITION_LIMIT");
    expect(f.local.control.status(f.id).continuation.reason).toBe("repetition-limit");
    const { writeFileSync } = await import("node:fs");
    writeFileSync(f.dir + "/regression.test.ts", "different");
    await f.v.check(f.id, f.b, approve);
    expect(f.local.control.status(f.id).continuation.reason).toBeNull();
    await c.send(f.id, third, approve);
    expect(c.history(f.id)).toHaveLength(3);
  } finally { f.close(); }
});

it("S7.4 serializes pause before start and distinguishes supported cancellation", async () => {
  const f = await fixture();
  const other = openLocal(f.home, f.dir);
  try {
    const stop = await f.stop();
    let starts = 0;
    const c = controller(f.local, { ...fake(), interruptible: true, start({ session }, signal) {
      starts++;
      return new Promise(resolve => signal.addEventListener("abort", () => resolve({ status: "cancelled", session })));
    } });
    await expect(c.send(f.id, stop, async () => { other.control.transition(f.ref, "pause"); })).rejects.toThrow("DISABLED");
    expect(starts).toBe(0);
    const resumed = other.control.transition(other.missions.inspect(f.id), "resume");
    const task = c.send(f.id, stop, approve);
    await new Promise(resolve => setImmediate(resolve));
    expect(starts).toBe(1);
    other.control.transition(resumed, "cancel");
    expect(other.control.status(f.id).hostStop).toBe("requested");
    expect(await task).toMatchObject({ status: "cancelled" });
    expect(other.control.status(f.id).hostStop).toBe("confirmed");
  } finally { other.close(); f.close(); }
});

it("S6.3 retains the originating version and never claims unsupported interruption", async () => {
  const f = await fixture();
  try {
    const cause = await f.stop();
    let finish!: () => void;
    const c = controller(f.local, fake(({ session }) => new Promise(resolve => {
      finish = () => resolve({ status: "finished", session, event: "old", response: "previous mandate" });
    })));
    const task = c.send(f.id, cause, approve);
    await new Promise(resolve => setImmediate(resolve));
    const draft = f.m.propose(f.ref, { ...f.m.inspect(f.id).active!.goal, constraints: ["new"] });
    const next = f.m.confirm(draft, draft.digest!);
    f.local.control.transition(next, "pause");
    expect(f.local.control.status(f.id).hostStop).toBe("unsupported");
    finish();
    await task;
    expect(c.history(f.id)[0]).toMatchObject({ revision: 1, status: "finished" });
    expect(f.m.inspect(f.id).active?.revision).toBe(2);
    await expect(c.send(f.id, await f.stop(undefined, 2), approve)).rejects.toThrow("DISABLED");
  } finally { f.close(); }
});

it("does not certify completion with an unresolved external turn", async () => {
  const f = await fixture();
  try {
    const c = controller(f.local, fake(async () => ({ status: "unknown" })));
    const { writeFileSync } = await import("node:fs");
    const { Verification } = await import("../src/application/verification.js");
    writeFileSync(f.dir + "/regression.test.ts", "corrected");
    const v = new Verification(f.local.knowledge, async () => ({ outcome: "pass", reason: "fixture" }));
    await v.check(f.id, f.b, approve);
    writeFileSync(f.dir + "/regression.test.ts", "fixture");
    await c.send(f.id, await f.stop(), approve);
    writeFileSync(f.dir + "/regression.test.ts", "corrected");
    const view = v.inspect(f.id);
    expect(view.criteria.every(item => item.status === "satisfied")).toBe(true);
    expect(() => v.complete(f.id, view.fingerprint)).toThrow("UNRESOLVED_TURN");
    expect(view.next).toBe("reconcile");
    expect(view.history).toEqual([]);
  } finally { f.close(); }
});

it("restricts automatic authority to the reviewed stop and its actual host successors", async () => {
  const f = await fixture();
  try {
    const c = controller(f.local);
    const initial = await f.stop();
    await c.authorize(f.id, initial, 4, 4, approve);
    await c.send(f.id, initial, approve);
    await expect(c.send(f.id, await f.stop(), approve)).rejects.toThrow("UNRELATED_STOP");
    expect(c.history(f.id)).toHaveLength(1);
    const fromHost = c.history(f.id)[0]!.event!;
    await c.send(f.id, await f.stop(fromHost), approve);
    expect(c.history(f.id)).toHaveLength(2);
  } finally { f.close(); }
});

it("S6.3 refuses to relabel a known response when a newer mandate is active", async () => {
  const f = await fixture();
  try {
    const c = controller(f.local);
    await c.send(f.id, await f.stop(), approve);
    const turn = c.history(f.id)[0]!;
    const draft = f.m.propose(f.ref, { ...f.m.inspect(f.id).active!.goal, constraints: ["new"] });
    f.m.confirm(draft, draft.digest!);
    await expect(f.stop(turn.event, 2)).rejects.toThrow("RECEIPT_MISMATCH");
    const observation = await f.stop(turn.event, 1);
    expect(f.local.observations.list(f.id).find(o => o.id === observation)).toMatchObject({
      attemptId: turn.operation, intentRevision: 1,
    });
  } finally { f.close(); }
});

it("rechecks pause before returning a manual handoff after capability loss", async () => {
  const f = await fixture();
  try {
    const c = controller(f.local, { ...fake(), refresh: async () => {
      f.local.control.transition(f.ref, "pause");
      return null;
    } });
    await expect(c.send(f.id, await f.stop(), approve)).rejects.toThrow("DISABLED");
    expect(c.history(f.id)).toEqual([]);
  } finally { f.close(); }
});

it("treats a replayed host terminal receipt as uncertain instead of a new success", async () => {
  const f = await fixture();
  try {
    const event = crypto.randomUUID();
    const cause = await f.stop(event);
    const c = controller(f.local, fake(async ({ session }) => ({ status: "finished", session, event, response: "old" })));
    expect(await c.send(f.id, cause, approve)).toMatchObject({ status: "unknown" });
    expect(c.history(f.id)[0]?.status).toBe("unknown");
  } finally { f.close(); }
});

it("a pause committed between reservation and launch prevents the send and spends no slot", async () => {
  const f = await fixture();
  const other = openLocal(f.home, f.dir);
  try {
    let starts = 0;
    const c = controller(f.local, fake(async () => { starts++; return { status: "unknown" }; }));
    const cause = await f.stop();
    await c.authorize(f.id, cause, 1, 2, approve);
    const original = f.m.store.write.bind(f.m.store);
    let paused = false;
    f.m.store.write = (...args) => {
      const receipt = original(...args);
      if (!paused && c.history(f.id).length) {
        paused = true;
        other.control.transition(other.missions.inspect(f.id), "pause");
      }
      return receipt;
    };
    await expect(c.send(f.id, cause, approve)).rejects.toThrow("DISABLED");
    expect(starts).toBe(0);
    expect(c.history(f.id)[0]?.status).toBe("not-sent");
    expect(other.control.status(f.id).continuation.used).toBe(0);
  } finally { other.close(); f.close(); }
});

it("S7.3 rejects permission expansion and stale reviews without consuming the stop", async () => {
  const f = await fixture();
  try {
    const cause = await f.stop();
    let starts = 0;
    const c = controller(f.local, fake(async ({ session }) => {
      starts++;
      return { status: "finished", session, event: crypto.randomUUID(), response: "Advice" };
    }));
    await expect(c.send(f.id, cause, approve, "external-write")).rejects.toThrow("PERMISSION_REQUIRED");
    const { writeFileSync } = await import("node:fs");
    await expect(c.send(f.id, cause, async () => {
      writeFileSync(f.dir + "/regression.test.ts", "updated");
    })).rejects.toThrow("STALE_APPROVAL");
    expect(starts).toBe(0);
    expect(c.history(f.id)).toEqual([]);
    await c.send(f.id, cause, approve);
    expect(starts).toBe(1);
  } finally { f.close(); }
});

it("S5.2 refuses contradictory error flags on an acknowledged successful result", async () => {
  const f = await fixture();
  try {
    const c = controller(f.local);
    await c.send(f.id, await f.stop(), approve);
    const turn = c.history(f.id)[0]!;
    await expect(f.local.observations.append(f.id, {
      schemaVersion: 1, kind: "claude-result", intentRevision: 1,
      result: { type: "result", uuid: turn.event, session_id: f.session, result: "Advice", is_error: true },
    })).rejects.toThrow("RECEIPT_MISMATCH");
    await f.stop(turn.event);
  } finally { f.close(); }
});

it("S7.2 still escalates equivalent retries when native capability disappears", async () => {
  const f = await fixture();
  try {
    const c = controller(f.local);
    for (let i = 0; i < 2; i++) await c.send(f.id, await f.stop(), approve);
    const manual = controller(f.local, { ...fake(), refresh: async () => null });
    await expect(manual.send(f.id, await f.stop(), approve)).rejects.toThrow("REPETITION_LIMIT");
    expect(c.history(f.id)).toHaveLength(2);
  } finally { f.close(); }
});

it("I3 stops advertising automatic dispatch after an unsolicited terminal cancellation", async () => {
  const f = await fixture();
  try {
    const c = controller(f.local, { ...fake(async ({ session }) => ({ session, status: "cancelled" })),
      interruptible: true });
    const cause = await f.stop();
    await c.authorize(f.id, cause, 2, 2, approve);
    await c.send(f.id, cause, approve);
    expect(f.local.control.status(f.id)).toMatchObject({ automaticDispatch: false,
      hostStop: "confirmed", continuation: { used: 1 } });
    await expect(c.send(f.id, await f.stop(), async () => { throw Error("APPROVAL_REQUIRED"); }))
      .rejects.toThrow("APPROVAL_REQUIRED");
  } finally { f.close(); }
});
