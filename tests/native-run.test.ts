import { expect, it } from "vitest";
import { NativeRun } from "../src/application/native.js";
import { fixture } from "./turn-fixture.js";
import { openLocal } from "../src/cli/local.js";
import type { NativeHost } from "../src/ports/native.js";

function host(f: Awaited<ReturnType<typeof fixture>>, start: NativeHost["start"]) {
  return new NativeRun(f.local.knowledge, f.local.observations, { agent: "codex", executable: "codex", start });
}
const answer = () => ({ session: crypto.randomUUID(), event: crypto.randomUUID(), response: "private answer" });
const yes = async () => {};

it("journals both linked receipts across restart without trusting or storing prose", async () => {
  const f = await fixture();
  try {
    const prompts: string[] = [];
    await host(f, async p => { prompts.push(p); return answer(); }).run(f.id, yes, true);
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain("private answer");
    const db = openLocal(f.home, f.dir);
    try {
      const events = db.observations.list(f.id);
      expect(events.map(e => e.kind)).toEqual(["native-result","native-result"]);
      expect(db.missions.read(f.id).attempts![1]!.cause).toBe(events[0]!.id);
      expect(JSON.stringify([events,db.missions.read(f.id)])).not.toContain("private answer");
      expect(db.verification.inspect(f.id).next).toBe("correct");
    } finally { db.close(); }
  } finally { f.close(); }
});

it.each(["denied","stale","lost","pause","duplicate"])("stops on %s", async mode => {
  const f = await fixture();
  try {
    let calls = 0;
    const receipt = answer();
    const runner = host(f, async () => {
      calls++;
      if (mode === "lost") throw Error();
      if (mode === "pause") { await Promise.resolve(); f.local.control.transition(f.ref,"pause"); }
      return receipt;
    });
    await expect(runner.run(f.id, async () => {
      if (mode === "denied") throw Error();
      if (mode === "stale") await f.stop();
    }, true)).rejects.toThrow();
    if (["lost","duplicate"].includes(mode)) {
      expect(f.local.verification.inspect(f.id).next).toBe("reconcile");
      await expect(runner.run(f.id,yes)).rejects.toThrow();
    }
    expect(calls).toBe(mode === "duplicate" ? 2 : ["lost","pause"].includes(mode) ? 1 : 0);
  } finally { f.close(); }
});

it("keeps a stop registered synchronously during launch", async () => {
  const f = await fixture();
  try {
    const run = host(f, async () => {
      f.local.control.transition(f.ref,"pause");
      return answer();
    });
    await expect(run.run(f.id,yes)).rejects.toThrow();
    expect(f.m.read(f.id).paused).toBe(true);
  } finally { f.close(); }
});

it("rejects a supposedly fresh session that already belongs to the mission", async () => {
  const f = await fixture();
  try {
    await expect(host(f, async () => ({ ...answer(), session: f.session })).run(f.id,yes)).rejects.toThrow();
    expect(f.local.observations.list(f.id)).toHaveLength(0);
  } finally { f.close(); }
});
