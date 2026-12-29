import { expect, it } from "vitest";
import { fixture } from "./turn-fixture.js";
import { Controller } from "../src/application/controller.js";
import { timeline } from "../src/application/recovery.js";

it("S9.1 S9.5 inspects references and gaps after a new decision without replay", async () => {
  const f = await fixture();
  try {
    let count = 0;
    const c = new Controller(f.local.knowledge, f.local.observations, {
      interruptible: false, refresh: async () => "fixture",
      async start({ session }) {
        count++;
        return { status: "finished", session, response: "Advice", event: "answer" };
      },
    });
    const cause = await f.stop();
    await c.send(f.id, cause, async () => {});
    const draft = f.m.propose(f.ref, { ...f.m.inspect(f.id).active!.goal, constraints: ["Keep API", "No deps"] });
    f.m.confirm(draft, draft.digest!);
    const before = f.m.read(f.id);
    const points = timeline(f.local.knowledge, f.local.observations, f.id);
    expect(points.filter(p => p.kind === "verification").map(p => p.outcome)).toEqual(["pass", "fail"]);
    expect(points.find(p => p.kind === "turn")).toMatchObject({
      revision: 1, cursor: cause, context: expect.any(String), missing: expect.arrayContaining(["host-history"]),
    });
    expect(points.filter(p => p.kind === "intent").map(p => p.revision)).toEqual([1, 2]);
    expect(f.m.read(f.id)).toEqual(before);
    expect(count).toBe(1);
  } finally { f.close(); }
});
