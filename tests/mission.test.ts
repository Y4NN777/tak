import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { openDatabase, applyMigrations } from "../src/storage/database.js";
import { SqliteStore } from "../src/adapters/storage/store.js";
import { Missions } from "../src/application/missions.js";

function setup() {
  const db = openDatabase();
  applyMigrations(db, "migrations");
  const store = new SqliteStore(db);
  const service = new Missions(store, "alice", "tak");
  const original = " Fix auth\nwithout changing the API. ";
  const id = randomUUID();
  const draft = service.prepare(original, id);
  return { db, store, service, original, id, draft };
}

const goal = {
  result: "Fix auth", constraints: ["Preserve API"], assumptions: [],
  criteria: [{ condition: "Regression passes", method: "npm test" }],
};

it("S1.1/S1.3/S6.1 keeps original, edits, actor and stable criterion history", () => {
  const { service, draft, original, id } = setup();
  expect(service.prepare(original, id)).toEqual(draft);
  expect(() => service.prepare("different", id)).toThrow("CONFLICT");
  expect(service.inspect(draft.id).original).toBe(original);
  const first = service.propose(draft, { ...goal, assumptions: ["rewrite"] });
  expect(service.inspect(draft.id).active).toBeUndefined();
  const edit = service.propose(first, goal);
  expect(() => service.confirm(edit, first.digest!)).toThrow("STALE");
  const active = service.confirm(edit, edit.digest!);
  const current = service.inspect(active.id);
  expect(current.active?.actor).toBe("alice");
  expect(current.active?.goal.assumptions).toEqual([]);
  expect(current.active?.goal.criteria[0]?.revision).toBe(1);
  expect(current.original).toBe(original);
  const update = service.propose(active, { ...current.active!.goal, result: "Fix auth v2" });
  expect(service.inspect(active.id).active?.revision).toBe(1);
  service.confirm(update, update.digest!);
  const history = service.inspect(active.id).versions;
  expect(history.map(v => v.revision)).toEqual([1, 2]);
  expect(history[0]?.goal.criteria[0]?.id).toEqual(history[1]?.goal.criteria[0]?.id);
  expect(() => service.propose(active, goal)).toThrow("STALE");
});

it("denies another principal/project and unconfirmed material edits", () => {
  const { service, store, draft } = setup();
  for (const stranger of [new Missions(store, "bob", "tak"), new Missions(store, "alice", "other")]) {
    expect(() => stranger.inspect(draft.id)).toThrow("UNAUTHORIZED");
    expect(() => stranger.propose(draft, goal)).toThrow("UNAUTHORIZED");
  }
  expect(() => service.confirm(draft, "bogus")).toThrow();
  expect(() => service.propose(draft, { ...goal, criteria: [] })).toThrow();
  expect(service.inspect(draft.id).versions).toHaveLength(0);
});

it("S6.2 distinguishes a host strategy from a proposed criterion change", () => {
  const { service, draft } = setup();
  const proposal = service.propose(draft, goal);
  const ref = service.confirm(proposal, proposal.digest!);
  const plan = { strategy: "Use a different internal algorithm" };
  expect(service.assess(ref.id, plan)).toBe("strategy-only");
  expect(service.assess(ref.id, { ...plan, criteria: [] })).toBe("requires-confirmation");
  expect(service.inspect(ref.id).active?.goal.criteria).toHaveLength(1);
});

it("restores an active criterion omitted by a draft without changing its identity", () => {
  const { service, draft } = setup();
  const proposed = service.propose(draft, goal);
  const ref = service.confirm(proposed, proposed.digest!);
  const approved = service.inspect(ref.id).active!.goal;
  const replacement = service.propose(ref, { ...goal, criteria: [{ condition: "Temporary", method: "manual" }] });
  service.propose(replacement, approved);
  expect(service.inspect(ref.id).proposal?.criteria).toEqual(approved.criteria);
});
