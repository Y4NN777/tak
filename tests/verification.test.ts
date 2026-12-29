import { expect, it } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal } from "../src/cli/local.js";
import { Verification } from "../src/application/verification.js";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "tak-proof-"));
  const local = openLocal(join(dir, "state"), dir);
  const m = local.missions;
  const write = (name: string, value: string) => writeFileSync(join(dir, name), value);
  const criteria = ["api", "behavior", "negative", "docs"].map(name => {
    write(name, "A");
    write(name + ".test.ts", "test");
    return { condition: name, method: name === "docs" ? "human" : "vitest " + name + ".test.ts",
      evidenceScope: "files:" + name };
  });
  const proposal = m.propose(m.prepare("fix"), { result: "fix", constraints: ["Keep API"], criteria });
  const ref = m.confirm(proposal, proposal.digest!);
  const ids = m.inspect(ref.id).active!.goal.criteria.map(c => c.id);
  const id = (index: number) => ids[index]!;
  const close = () => { local.close(); rmSync(dir, { recursive: true, force: true }); };
  return { dir, local, m, ref, id, write, close };
}

it("S5.2–S5.3 records attributed checks, tracks dirty inputs and retains contradictions", async () => {
  const { local, ref, id, write, close, dir } = fixture();
  try {
    let outcome: "pass" | "fail" = "pass";
    const v = new Verification(local.knowledge, async () => ({ outcome, reason: "fixture" }));
    const run = () => v.check(ref.id, id(0), async () => {});
    const pass = await run();
    expect(pass).toMatchObject({ criterion: id(0), revision: 1, intentRevision: 1,
      method: "vitest api.test.ts", source: "vitest", outcome: "pass" });
    const status = () => v.inspect(ref.id).criteria[0]!.status;
    expect(status()).toBe("satisfied");
    write("api", "B");
    expect(status()).toBe("unknown");
    outcome = "fail";
    await run();
    expect(status()).toBe("failed");
    outcome = "pass";
    await run();
    expect(status()).toBe("contested");
    const reopened = openLocal(join(dir, "state"), dir);
    try {
      const view = reopened.verification.inspect(ref.id);
      expect(view.evidence).toHaveLength(3);
      expect(view.criteria[0]?.evidence).not.toContain(pass.id);
    } finally { reopened.close(); }
    await expect(v.check(ref.id, id(3), async () => {})).rejects.toThrow("METHOD");
  } finally { close(); }
});

it("S5.1/S5.4 only accepts an explicit judgment for the reviewed subjective criterion", async () => {
  const { local, ref, id, write, close } = fixture();
  const v = local.verification;
  try {
    await expect(v.judge(ref.id, id(0), "pass", async () => {})).rejects.toThrow("METHOD");
    await expect(v.judge(ref.id, id(3), "pass", async () => write("docs", "B"))).rejects.toThrow("STALE");
    await expect(v.judge(ref.id, id(3), "pass", async () => { throw Error("DENIED"); })).rejects.toThrow("DENIED");
    expect(v.inspect(ref.id).evidence).toEqual([]);
    const receipt = await v.judge(ref.id, id(3), "pass", async (action, details) => {
      expect(action).toBe("judge pass");
      expect(details).toMatchObject({ item: { condition: "docs", method: "human" } });
    });
    expect(receipt).toMatchObject({ actor: local.missions.scope.owner, source: "human" });
    expect(v.inspect(ref.id).criteria[3]?.status).toBe("satisfied");
  } finally { close(); }
});

it("S5.4 rejects incomplete and stale closure and keeps an attributable completion across restart", async () => {
  const { local, ref, id, write, close, dir } = fixture();
  try {
    let negative = true;
    const v = new Verification(local.knowledge, async (_, file) => ({
      outcome: negative && file === "negative.test.ts" ? "fail" : "pass", reason: "fixture",
    }));
    const check = (i: number) => v.check(ref.id, id(i), async () => {});
    await check(0);
    await check(1);
    await check(2);
    local.knowledge.capture(ref, { origin: "agent", content: "Everything passed" });
    const partial = v.inspect(ref.id);
    expect(partial.criteria.map(c => c.status)).toEqual(["satisfied", "satisfied", "failed", "unknown"]);
    expect(() => v.complete(ref.id, partial.fingerprint)).toThrow("INCOMPLETE");
    negative = false;
    write("negative", "B");
    await check(2);
    await v.judge(ref.id, id(3), "pass", async () => {});
    const ready = v.inspect(ref.id);
    write("behavior", "changed");
    expect(() => v.complete(ref.id, ready.fingerprint)).toThrow("STALE");
    expect(v.inspect(ref.id).completion).toBeNull();
    write("behavior", "A");
    const done = v.complete(ref.id, v.inspect(ref.id).fingerprint);
    expect(local.control.status(ref.id)).toMatchObject({ state: "verified", next: null });
    expect(done.criteria).toHaveLength(4);
    expect(done.criteria.every(c => c.artifact && c.evidence.length && c.status === "satisfied")).toBe(true);
    const reopened = openLocal(join(dir, "state"), dir);
    try {
      expect(reopened.verification.inspect(ref.id).completion).toEqual(done);
      write("docs", "updated");
      expect(reopened.verification.inspect(ref.id).completion).toBeNull();
      expect(reopened.verification.inspect(ref.id).history).toEqual([done]);
    } finally { reopened.close(); }
  } finally { close(); }
});

it("S5.5 separates fixes, checks, human judgment and progress preserved in context", async () => {
  const { local, ref, id, close } = fixture();
  try {
    const { compose } = await import("../src/application/context.js");
    const v = new Verification(local.knowledge, async (_, file) => ({
      outcome: file === "api.test.ts" ? "pass" : file === "negative.test.ts" ? "fail" : "unavailable",
      reason: "fixture",
    }));
    for (const n of [0, 1, 2]) await v.check(ref.id, id(n), async () => {});
    expect(local.control.status(ref.id)).toMatchObject({
      next: "correct", progress: { verified: 1, total: 4 },
    });
    const { context } = compose(local.knowledge, ref.id);
    expect(context.pending).toMatchObject([
      { id: id(1), action: "collect-evidence" }, { id: id(2), action: "correct" },
      { id: id(3), action: "request-judgment" },
    ]);
    expect(context.preserve).toEqual([id(0)]);
    expect(context.goal.constraints).toEqual(["Keep API"]);
  } finally { close(); }
});

it("keeps evidence inspection read-only and denies unattended check and judgment", async () => {
  const { missionCommand } = await import("../src/cli/mission.js");
  const { vi } = await import("vitest");
  const dir = mkdtempSync(join(tmpdir(), "tak-cli-"));
  vi.stubEnv("TAK_HOME", dir);
  const local = openLocal();
  try {
    const m = local.missions;
    const p = m.propose(m.prepare("test CLI"), { result: "test", criteria: [
      { condition: "pass", method: "vitest tests/verdicts.test.ts", evidenceScope: "files:src" },
      { condition: "review", method: "human", evidenceScope: "files:README.md" },
    ] });
    const ref = m.confirm(p, p.digest!);
    const [a, b] = m.inspect(ref.id).active!.goal.criteria;
    await expect(missionCommand(["evidence", ref.id])).resolves.toMatchObject({ evidence: [], completion: null });
    await expect(missionCommand(["check", ref.id, a!.id!])).rejects.toThrow("INTERACTIVE_APPROVAL_REQUIRED");
    await expect(missionCommand(["judge", ref.id, b!.id!, "pass"])).rejects.toThrow("INTERACTIVE_APPROVAL_REQUIRED");
    await expect(missionCommand(["complete", ref.id, "forged"])).rejects.toThrow("STALE");
    expect(local.verification.inspect(ref.id).evidence).toEqual([]);
  } finally { local.close(); vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); }
});

it("blocks completion on another connection while a fresh check is running", async () => {
  const { local, ref, id, close, dir } = fixture();
  const other = openLocal(join(dir, "state"), dir);
  try {
    const green = new Verification(local.knowledge, async () => ({ outcome: "pass", reason: "fixture" }));
    for (const i of [0, 1, 2]) await green.check(ref.id, id(i), async () => {});
    await green.judge(ref.id, id(3), "pass", async () => {});
    const prior = green.inspect(ref.id).fingerprint;
    let attempt = "";
    const rerun = new Verification(local.knowledge, async () => {
      try { other.verification.complete(ref.id, prior); attempt = "completed"; }
      catch (error) { attempt = (error as Error).message; }
      return { outcome: "fail", reason: "assertion" };
    });
    await rerun.check(ref.id, id(0), async () => {});
    expect(attempt).toBe("STALE_REVISION");
    const current = other.verification.inspect(ref.id);
    expect(current.history).toEqual([]);
    expect(current.criteria[0]?.status).toBe("contested");
  } finally { other.close(); close(); }
});

it("does not reuse a check across a dirty edit or a new mandate during execution", async () => {
  const { local, ref, id, close, write, m } = fixture();
  try {
    let calls = 0;
    const v = new Verification(local.knowledge, async () => {
      if (++calls === 1) write("api", "changed");
      else {
        const goal = m.inspect(ref.id).active!.goal;
        const p = m.propose(ref, { ...goal, constraints: ["New requirement"] });
        m.confirm(p, p.digest!);
      }
      return { outcome: "pass", reason: "fixture" };
    });
    await expect(v.check(ref.id, id(0), async () => write("api", "edited"))).rejects.toThrow("STALE_APPROVAL");
    expect(calls).toBe(0);
    expect(await v.check(ref.id, id(0), async () => {})).toMatchObject({
      outcome: "unavailable", reason: "artifact-changed",
    });
    const late = await v.check(ref.id, id(0), async () => {});
    expect(late.intentRevision).toBe(1);
    const current = v.inspect(ref.id);
    expect(current.intentRevision).toBe(2);
    expect(current.criteria[0]).toMatchObject({ evidence: [], status: "unknown" });
    expect(current.evidence).toContainEqual(late);
  } finally { close(); }
});

it("S5.4 keeps inconclusive attempts in history outside the completion proof", async () => {
  const { local, ref, id, close } = fixture();
  try {
    const ok = async () => {};
    const absent = new Verification(local.knowledge, async () => ({ outcome: "unavailable", reason: "missing-runner" }));
    const missing = await absent.check(ref.id, id(0), ok);
    const v = new Verification(local.knowledge, async () => ({ outcome: "pass", reason: "fixture" }));
    for (const i of [0, 1, 2]) await v.check(ref.id, id(i), ok);
    await v.judge(ref.id, id(3), "pass", ok);
    const receipt = v.complete(ref.id, v.inspect(ref.id).fingerprint);
    expect(receipt.criteria[0]?.evidence).not.toContain(missing.id);
    expect(v.inspect(ref.id).evidence).toContainEqual(missing);
  } finally { close(); }
});
