import { expect, it } from "vitest";
import { fixture } from "./turn-fixture.js";
import { writeFileSync, readFileSync } from "node:fs";
import { Verification } from "../src/application/verification.js";
import { invalidate, recover, recordRecovery, timeline } from "../src/application/recovery.js";
import { Controller } from "../src/application/controller.js";

const ok = async () => {};
it("S9.3 S9.5 reconstructs from an earlier point under current constraints without rollback or replay", async () => {
  const f = await fixture();
  try {
    const k = f.local.knowledge;
    let counter = 0;
    const c = new Controller(k, f.local.observations, {
      interruptible: false, refresh: async () => "fixture",
      async start({ session }) {
        counter++;
        return { status: "finished", session, response: "Advice", event: "response" };
      },
    });
    const stop = await f.stop();
    await c.authorize(f.id, stop, 2, 3, ok);
    await c.send(f.id, stop, ok);
    const first = f.v.inspect(f.id).evidence[0]!.id;
    const draft = f.m.propose(f.m.inspect(f.id), { ...f.m.inspect(f.id).active!.goal,
      assumptions: ["wrong"], constraints: ["Keep API", "No deps"] });
    f.m.confirm(draft, draft.digest!);
    const fail = await f.v.check(f.id, f.b, ok);
    await invalidate(k, f.id, 0, fail.id, ok);
    writeFileSync(f.dir + "/internal.test.ts", "valid change");
    const plan = recover(k, f.local.observations, f.id, first);
    expect(plan.action).toBe("reconstruct");
    expect(plan.context.goal.constraints).toContain("No deps");
    expect(JSON.stringify(plan.context)).not.toContain("wrong");
    expect(plan.context.preserve).toEqual([]);
    expect(plan.reason).toContain(fail.id);
    await f.v.check(f.id, f.a, ok);
    expect(recover(k, f.local.observations, f.id).context.preserve).toEqual([f.a]);
    expect(readFileSync(f.dir + "/internal.test.ts", "utf8")).toBe("valid change");
    expect(counter).toBe(1);
    expect(f.local.control.status(f.id).continuation.used).toBe(1);
    f.local.control.transition(f.m.inspect(f.id), "pause");
    expect(() => recover(k, f.local.observations, f.id)).toThrow("BLOCKED");
  } finally { f.close(); }
});

it("S9.4 distinguishes correction from missing dependencies", async () => {
  const f = await fixture();
  try {
    const { knowledge: k, observations } = f.local;
    expect(recover(k, observations, f.id).action).toBe("correct");
    writeFileSync(f.dir + "/regression.test.ts", "changed");
    const v = new Verification(k, async () => ({ outcome: "unavailable", reason: "missing-dependency" }));
    const check = await v.check(f.id, f.b, ok);
    expect(recover(k, observations, f.id)).toMatchObject({ action: "restore-dependency",
      reason: expect.stringContaining(check.id) });
    expect(() => recover(k, observations, f.id, "absent")).toThrow("UNKNOWN_POINT");
  } finally { f.close(); }
});

it("links an approved context revision and rejects artifact changes during approval", async () => {
  const f = await fixture();
  try {
    const { knowledge: k, observations: log } = f.local;
    const point = f.v.inspect(f.id).evidence[0]!.id;
    await expect(recordRecovery(k, log, f.id, point, async () => {
      writeFileSync(f.dir + "/internal.test.ts", "another");
    })).rejects.toThrow("STALE");
    await recordRecovery(k, log, f.id, point, ok);
    const last = timeline(k, log, f.id).at(-1);
    expect(last).toMatchObject({ kind: "recovery", parent: point, context: expect.any(String) });
    expect(f.m.read(f.id).recoveries).toHaveLength(1);
  } finally { f.close(); }
});

it("does not prefer stale passes", async () => {
  const f = await fixture();
  try {
    const { knowledge: k, observations: log } = f.local;
    writeFileSync(f.dir + "/internal.test.ts", "new revision");
    expect(recover(k, log, f.id).point.kind).toBe("intent");
  } finally { f.close(); }
});

it("S9.3 retains only positive proof when a missing runner is restored", async () => {
  const f = await fixture();
  try {
    const { knowledge: k, observations: log } = f.local;
    const absent = new Verification(k, async () => ({ outcome: "unavailable", reason: "missing-runner" }));
    const missing = await absent.check(f.id, f.a, ok);
    const current = await f.v.check(f.id, f.a, ok);
    const plan = recover(k, log, f.id, "intent-1");
    expect(plan.retained).toContain(current.id);
    expect(plan.retained).not.toContain(missing.id);
    expect(f.v.inspect(f.id).evidence).toContainEqual(missing);
  } finally { f.close(); }
});
