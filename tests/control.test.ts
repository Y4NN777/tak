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
