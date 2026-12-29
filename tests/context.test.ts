import { it, expect } from "vitest";
import { applyMigrations, openDatabase } from "../src/storage/database.js";
import { SqliteStore } from "../src/adapters/storage/store.js";
import { Missions } from "../src/application/missions.js";
import { Knowledge } from "../src/application/knowledge.js";
import { Control } from "../src/application/control.js";
import { compose } from "../src/application/context.js";

function setup() {
  const db = openDatabase();
  applyMigrations(db, "migrations");
  const store = new SqliteStore(db);
  const m = new Missions(store, "owner", "tak");
  const k = new Knowledge(m);
  const goal = { result: "Réparer 🔧", constraints: ["Preserve API"],
    criteria: [{ condition: "Regression passes", method: "npm test" }] };
  function prepare(service: Missions) {
    const proposal = service.propose(service.prepare("fix"), goal);
    return service.confirm(proposal, proposal.digest!);
  }
  return { m, k, store, prepare, goal, ref: prepare(m) };
}

const source = { origin: "prompt", content: "Preserve the API" };
const rule = { key: "api", value: "preserve", scope: "project" };
it("S3.1/S3.4 reuses current scoped decisions with provenance and excludes unapproved material", () => {
  const { m, k, store, prepare, ref, goal } = setup();
  const old = k.capture(ref, source, { ...rule, value: "obsolete" });
  const replacement = k.capture(k.decide(old, old.digest!, "project"), source,
    { ...rule, supersedes: old.decision });
  k.decide(replacement, replacement.digest!, "project");
  const next = prepare(m);
  const candidate = k.capture(next, source, { ...rule, value: "candidate-only" });
  const imported = k.capture(candidate, { origin: "import", content: "import-only" });
  const revised = m.propose(imported, { ...goal, result: "Current work" });
  m.confirm(revised, revised.digest!);
  const result = compose(k, next.id);
  expect(result.context.intent.revision).toBe(2);
  expect(result.context.goal.result).toBe("Current work");
  expect(result.context.pending).toHaveLength(1);
  expect(result.context.rules).toMatchObject([{ id: replacement.decision, revision: 2,
    source: replacement.source, sourceRevision: 1, rule: { value: "preserve" } }]);
  expect(JSON.stringify(result.context)).not.toMatch(/obsolete|candidate-only|import-only/);
  const other = new Missions(store, "owner", "other");
  expect(compose(new Knowledge(other), prepare(other).id).context.rules).toEqual([]);
});

it("refuses an unconfirmed, disabled or conflicting mandate", () => {
  const { m, k, ref } = setup();
  expect(() => compose(k, m.prepare("pending").id)).toThrow("NO_ACTIVE_MANDATE");
  const control = new Control(k);
  const paused = control.transition(ref, "pause");
  expect(() => compose(k, ref.id)).toThrow("NO_ACTIVE_MANDATE");
  const a = k.capture(control.transition(paused, "resume"), source, rule);
  const b = k.capture(k.decide(a, a.digest!, "project"), source, { ...rule, value: "break" });
  k.decide(b, b.digest!, "project");
  expect(() => compose(k, ref.id)).toThrow("CONFLICT");
});
