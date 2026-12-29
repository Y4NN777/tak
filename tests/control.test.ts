import { expect, it } from "vitest";
import { applyMigrations, openDatabase } from "../src/storage/database.js";
import { SqliteStore } from "../src/adapters/storage/store.js";
import { Missions } from "../src/application/missions.js";
import { Knowledge } from "../src/application/knowledge.js";
import { Control } from "../src/application/control.js";
import { Discovery } from "../src/application/discovery.js";

function setup() {
  const db = openDatabase();
  applyMigrations(db, "migrations");
  const missions = new Missions(new SqliteStore(db), "alice", "tak");
  const k = new Knowledge(missions);
  const control = new Control(k);
  const prepared = missions.propose(missions.prepare("fix"), {
    result: "fix auth", criteria: [{ condition: "test passes", method: "npm test" }],
  });
  const active = missions.confirm(prepared, prepared.digest!);
  return { db, missions, k, control, active };
}

it("I2/I3 persists controls, preserves records and suppresses assistance", async () => {
  const { control, active, k, missions } = setup();
  const paused = control.transition(active, "pause");
  expect(control.status(active.id)).toMatchObject({
    state: "paused", next: null, hostStop: "unverified", criteria: [{ status: "unknown" }],
  });
  expect(k.view(active.id).instruction).toBeNull();
  expect(() => control.transition(active, "resume")).toThrow("STALE");
  const resumed = control.transition(paused, "resume");
  expect(k.view(active.id).instruction?.revision).toBe(1);
  const disabled = control.transition(resumed, "disable");
  expect(k.view(active.id).instruction).toBeNull();
  const saved = k.capture(disabled, { origin: "prompt", content: "a later request" });
  await expect(new Discovery(k).run(saved)).rejects.toThrow("DISABLED");
  expect(missions.inspect(active.id).original).toBe("fix");
  const enabled = control.transition(saved, "enable");
  const cancelled = control.transition(enabled, "cancel");
  expect(control.status(active.id).state).toBe("cancelled");
  expect(() => control.transition(cancelled, "resume")).toThrow("CANCELLED");
  expect(() => missions.propose(cancelled, {})).toThrow("CANCELLED");
});

it("I4/S3.3 excludes restricted input from views, inference and recipient payloads", async () => {
  const { k, control, active } = setup();
  const input = { origin: "prompt", content: "SYNTHETIC_SECRET", restricted: true };
  const a = k.capture(active, input);
  const snapshot = k.view(a.id);
  expect(JSON.stringify(snapshot)).not.toContain(input.content);
  expect(snapshot.sources[0]?.restricted).toBe(true);
  expect(control.payload(a.id, "local").missing).toContain(a.source);
  expect(control.payload(a.id, "external")).toMatchObject({ instruction: null, reason: "TRANSMISSION_DISABLED" });
  expect(() => k.capture(a, input, { key: "test", value: input.content, scope: "mission" })).toThrow("UNAUTHORIZED");
  await expect(new Discovery(k).run(a)).rejects.toThrow("UNAUTHORIZED");
});

it("I4 removes source and dependent material even after cancellation without cross-scope deletion", () => {
  const { k, control, db, active, missions } = setup();
  const text = "source-to-forget";
  const candidate = k.capture(active, { origin: "prompt", content: text },
    { key: "note", value: text, scope: "project" });
  const saved = k.decide(candidate, candidate.digest!, "project");
  const elsewhere = missions.prepare("another task");
  expect(JSON.stringify(k.view(elsewhere.id))).toContain(text);
  const { approval } = control.deletion(saved.id, candidate.source!);
  expect(() => control.forget(elsewhere.id, candidate.source!, approval)).toThrow("UNAUTHORIZED");
  control.transition(saved, "cancel");
  const removed = control.forget(saved.id, candidate.source!, approval, "delete-1");
  expect(control.forget(saved.id, candidate.source!, approval, "delete-1")).toEqual(removed);
  expect(JSON.stringify(k.view(saved.id))).not.toContain(text);
  expect(JSON.stringify(k.view(elsewhere.id))).not.toContain(text);
  expect(db.prepare("SELECT content,revision FROM sources WHERE id=?").get(candidate.source))
    .toEqual({ content: null, revision: 2 });
  expect(db.prepare("SELECT COUNT(*) AS n FROM decisions").get()).toEqual({ n: 0 });
  expect(() => control.forget(saved.id, candidate.source!, approval)).toThrow("UNAUTHORIZED");
});

it("allows revoking reusable rules after cancellation without reopening the mission", () => {
  const { k, active, control, missions } = setup();
  const candidate = k.capture(active, { origin: "prompt", content: "Use JSON" },
    { key: "format", value: "JSON", scope: "project" });
  const ref = control.transition(k.decide(candidate, candidate.digest!, "project"), "cancel");
  const other = missions.prepare("another mission");
  expect(k.view(other.id).rules).toHaveLength(1);
  const removed = k.revoke(ref, candidate.decision!);
  expect(k.view(other.id).rules).toHaveLength(0);
  expect(control.status(ref.id).state).toBe("cancelled");
  expect(() => control.transition(removed, "resume")).toThrow("CANCELLED");
});

it("requires fresh consent when another mission adds a dependent exception during deletion review", () => {
  const { k, control, active, missions } = setup();
  const rule = { key: "api", value: "keep", scope: "project" };
  const input = { origin: "prompt", content: "Keep API" };
  const parent = k.capture(active, input, rule);
  k.decide(parent, parent.digest!, "project");
  const source = k.view(active.id).sources[0]!;
  const review = control.deletion(active.id, source.id);
  const child = k.capture(missions.prepare("other"), input,
    { ...rule, scope: "mission", subject: "parse", value: "change", supersedes: parent.decision });
  k.decide(child, child.digest!, "mission");
  expect(() => control.forget(active.id, source.id, review.approval)).toThrow("STALE");
  expect(k.view(child.id, "parse").rules[0]?.id).toBe(child.decision);
});
