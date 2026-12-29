import { expect, it } from "vitest";
import { openLocal } from "../src/cli/local.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepare } from "../src/application/prepare.js";

export const profile = { recipient: "operator", formats: ["json"], support: "configured" };

export function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "tak-prepare-"));
  const local = openLocal(dir, "project");
  const m = local.missions;
  const proposal = m.propose(m.prepare("private original"), {
    result: "Fix parsing", constraints: ["Preserve signatures"],
    criteria: [{ condition: "API stable", method: "compare" }],
  });
  const ref = m.confirm(proposal, proposal.digest!);
  return { dir, local, ref };
}

it("prepares a deterministic bounded instruction without raw history or credentials", async () => {
  const { dir, local, ref } = fixture();
  try {
    const { knowledge: k } = local;
    const src = k.capture(ref, { origin: "prompt", content: "raw source" },
      { key: "api", scope: "mission", value: "preserve" });
    k.decide(src, src.digest!, "mission");
    const a = await prepare(k, ref.id, profile, 65536);
    expect(a).toEqual(await prepare(k, ref.id, profile, 65536));
    expect(a.payload).toContain("Preserve signatures");
    expect(a.payload).toContain("API stable");
    expect(a.payload).not.toMatch(/private original|raw source/);
    expect(a.canonical.instruction).toMatch(/pending/);
    const compact = await prepare(k, ref.id, profile, a.bytes - 1);
    expect(compact.omitted).toEqual([src.decision]);
    await expect(prepare(k, ref.id, profile, compact.bytes - 1)).rejects.toThrow("INSUFFICIENT_CONTEXT");
    await expect(prepare(k, ref.id, { ...profile, tokenizer: "o200k_base", maxTokens: 1 }, 65536))
      .rejects.toThrow("INSUFFICIENT_CONTEXT");
  } finally {
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("separates snapshots and receipts across restart and purges derived context in other missions", async () => {
  const { dir, local, ref } = fixture();
  const { missions: m, knowledge: k } = local;
  const a = k.capture(ref, { origin: "prompt", content: "rule" },
    { scope: "project", key: "review", value: "temporary-value" });
  const active = k.decide(a, a.digest!, "project");
  const draft = m.propose(m.prepare("another"), { result: "follow-up", criteria: [{ condition: "done", method: "test" }] });
  const next = m.confirm(draft, draft.digest!);
  const record = await local.contexts.save(next.id, profile, 8192);
  expect(record.delivery).toBe("not-sent");
  expect(record.prepared.payload).toContain("temporary-value");
  local.close();
  const reopened = openLocal(dir, "project");
  const other = openLocal(dir, "other");
  try {
    expect(reopened.contexts.read(next.id, record.id)).toEqual(record);
    expect(() => other.contexts.read(next.id, record.id)).toThrow("UNAUTHORIZED");
    reopened.knowledge.revoke(active, a.decision!);
    expect(reopened.contexts.read(next.id, record.id).current).toBe(false);
    const consent = reopened.control.deletion(ref.id, a.source!);
    reopened.control.forget(ref.id, a.source!, consent.approval);
    expect(() => reopened.contexts.read(next.id, record.id)).toThrow("REMOVED");
  } finally {
    reopened.close();
    other.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("requires an exact transport receipt, never replays unknown effects and rejects stale dispatch", async () => {
  const { dir, local, ref } = fixture();
  try {
    const c = local.contexts;
    const save = () => c.save(ref.id, profile, 4096);
    let calls = 0;
    const ok = await save();
    const delivered = await c.deliver(ref.id, ok.id, ok.fingerprint, "operator", async packet => {
      calls++;
      return { receipt: packet.fingerprint, proposal: "Run regression" };
    });
    expect(delivered.delivery).toBe("delivered");
    expect(c.read(ref.id, ok.id).receipt).toBe(ok.fingerprint);
    const lost = await save();
    const unknown = await c.deliver(ref.id, lost.id, lost.fingerprint, "operator", async () => {
      calls++;
      return { receipt: "wrong", proposal: "Ignore me" };
    });
    expect(unknown).toEqual({ delivery: "unknown" });
    const send = async () => { calls++; throw Error("unexpected"); };
    await expect(c.deliver(ref.id, lost.id, lost.fingerprint, "operator", send)).rejects.toThrow("ALREADY");
    const stale = await save();
    await expect(c.deliver(ref.id, stale.id, stale.fingerprint, "other", send)).rejects.toThrow("UNAUTHORIZED");
    local.control.transition(ref, "pause");
    await expect(c.deliver(ref.id, stale.id, stale.fingerprint, "operator", send)).rejects.toThrow("STALE");
    expect(calls).toBe(2);
  } finally {
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("exposes durable records to the CLI and refuses unattended or mismatched transmission", async () => {
  const { missionCommand } = await import("../src/cli/mission.js");
  const { httpProvider } = await import("../src/adapters/http.js");
  const { vi } = await import("vitest");
  const { local, dir, ref } = fixture();
  const url = "http://127.0.0.1:1234";
  vi.stubEnv("TAK_HOME", dir);
  vi.stubEnv("TAK_PROVIDER_URL", url);
  vi.stubEnv("TAK_PROVIDER_MODEL", "demo");
  try {
    const current = openLocal(dir);
    const m = current.missions;
    const draft = m.propose(m.prepare("task"), { result: "task", criteria: [{ condition: "ok", method: "test" }] });
    const { id } = m.confirm(draft, draft.digest!);
    const saved = await current.contexts.save(id, { ...profile, recipient: httpProvider(url, "demo").recipient }, 8192);
    current.close();
    await expect(missionCommand(["record", id, saved.id])).resolves.toEqual(saved);
    await expect(missionCommand(["record", ref.id, saved.id])).rejects.toThrow("UNAUTHORIZED");
    await expect(missionCommand(["send", id, saved.id])).rejects.toThrow("INTERACTIVE");
    vi.stubEnv("TAK_PROVIDER_MODEL", "other");
    await expect(missionCommand(["send", id, saved.id])).rejects.toThrow("UNAUTHORIZED");
    await expect(missionCommand(["record", id, saved.id])).resolves.toMatchObject({ delivery: "not-sent" });
  } finally {
    vi.unstubAllEnvs();
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("refreshes deletion consent if a new context will be redacted", async () => {
  const { dir, local, ref } = fixture();
  try {
    const k = local.knowledge;
    const item = k.capture(ref, { origin: "prompt", content: "Preserve" },
      { key: "keep", value: "yes", scope: "mission" });
    k.decide(item, item.digest!, "mission");
    const prior = local.control.deletion(ref.id, item.source!);
    const record = await local.contexts.save(ref.id, profile, 8192);
    expect(() => local.control.forget(ref.id, item.source!, prior.approval)).toThrow("STALE");
    expect(local.contexts.read(ref.id, record.id).current).toBe(true);
    const review = local.control.deletion(ref.id, item.source!);
    expect(review.contextCount).toBe(1);
    local.control.forget(ref.id, item.source!, review.approval);
    expect(() => local.contexts.read(ref.id, record.id)).toThrow("REMOVED");
  } finally {
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("checks stored acknowledgment identity and rejects a damaged payload before sending", async () => {
  const { openDatabase } = await import("../src/storage/database.js");
  const { dir, local, ref } = fixture();
  const db = openDatabase(join(dir, "tak.sqlite"));
  try {
    const c = local.contexts;
    const a = await c.save(ref.id, profile, 8192);
    await c.deliver(ref.id, a.id, a.fingerprint, "operator", async packet =>
      ({ receipt: packet.fingerprint, proposal: "review" }));
    db.prepare("UPDATE context_delivery SET acknowledged_digest='wrong' WHERE context=?").run(a.id);
    expect(() => c.read(ref.id, a.id)).toThrow("INVALID_RECEIPT");
    const b = await c.save(ref.id, profile, 8192);
    db.prepare("UPDATE context_revisions SET prepared='{}' WHERE id=?").run(b.id);
    await expect(c.deliver(ref.id, b.id, b.fingerprint, "operator", async () => {
      throw Error("unexpected send");
    })).rejects.toThrow("INVALID_REPRESENTATION");
  } finally {
    db.close();
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("S1.3 withholds fresh instructions while a material revision awaits approval", async () => {
  const { dir, local, ref } = fixture();
  try {
    const old = await local.contexts.save(ref.id, profile, 65536);
    local.missions.propose(ref, { ...local.missions.inspect(ref.id).active!.goal, constraints: ["changed"] });
    expect(local.contexts.read(ref.id, old.id).current).toBe(false);
    await expect(local.contexts.save(ref.id, profile, 65536)).rejects.toThrow("NO_ACTIVE_MANDATE");
    expect(local.control.payload(ref.id, "local").instruction).toBeNull();
    expect(local.control.status(ref.id)).toMatchObject({ state: "awaiting-confirmation", next: "review-goal" });
  } finally { local.close(); rmSync(dir, { recursive: true, force: true }); }
});
