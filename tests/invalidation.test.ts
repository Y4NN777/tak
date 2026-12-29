import { expect, it } from "vitest";
import { fixture } from "./turn-fixture.js";
import { invalidate } from "../src/application/recovery.js";
import { compose } from "../src/application/context.js";

it("S9.2 retires a disproved assumption only on confirmed current negative evidence", async () => {
  const f = await fixture();
  try {
    const draft = f.m.propose(f.ref, { ...f.m.inspect(f.id).active!.goal, assumptions: ["UTC always"] });
    f.m.confirm(draft, draft.digest!);
    const ok = async () => {};
    const pass = await f.v.check(f.id, f.a, ok);
    const fail = await f.v.check(f.id, f.b, ok);
    const retire = (id: string, approve = ok) => invalidate(f.local.knowledge, f.id, 0, id, approve);
    await expect(retire(pass.id)).rejects.toThrow("NEGATIVE");
    await expect(retire(fail.id, async () => { throw Error("DENIED"); })).rejects.toThrow("DENIED");
    expect(compose(f.local.knowledge, f.id).context.goal.assumptions).toEqual(["UTC always"]);
    await retire(fail.id);
    const m = f.m.inspect(f.id);
    expect(m.active?.revision).toBe(3);
    expect(m.versions[1]?.goal.assumptions).toEqual(["UTC always"]);
    expect(m.invalidations?.[0]).toMatchObject({ revision: 2, index: 0, evidence: fail.id });
    expect(JSON.stringify(compose(f.local.knowledge, f.id).context)).not.toContain("UTC always");
    expect(f.v.inspect(f.id).evidence).toContainEqual(fail);
  } finally { f.close(); }
});

it("excludes a retired claim repeated by a progress source", async () => {
  const f = await fixture();
  try {
    const k = f.local.knowledge;
    const ok = async () => {};
    const draft = f.m.propose(f.ref, { ...f.m.inspect(f.id).active!.goal, assumptions: ["Must use UTC"] });
    f.m.confirm(draft, draft.digest!);
    const fail = await f.v.check(f.id, f.b, ok);
    await invalidate(k, f.id, 0, fail.id, ok);
    k.capture(f.m.inspect(f.id), { origin: "progress", content: JSON.stringify({
      revision: "b", summary: "Reminder: must use UTC.",
    }) });
    expect(compose(k, f.id).context.observation).toBeNull();
  } finally { f.close(); }
});
