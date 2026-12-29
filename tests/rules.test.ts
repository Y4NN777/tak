import { expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyMigrations, openDatabase } from "../src/storage/database.js";
import { SqliteStore } from "../src/adapters/storage/store.js";
import { Missions } from "../src/application/missions.js";
import { Knowledge } from "../src/application/knowledge.js";

const keep = { key: "api.signature", value: "preserve", scope: "project" };
const prompt = { origin: "prompt", content: "Preserve the API" };

it("S1.6/S6.4 binds exact scope, survives restart and isolates projects and people", () => {
  const dir = mkdtempSync(join(tmpdir(), "tak-rules-"));
  const path = join(dir, "db");
  let db = openDatabase(path);
  try {
    applyMigrations(db, "migrations");
    const missions = new Missions(new SqliteStore(db), "alice", "tak");
    const k = new Knowledge(missions);
    const ref = missions.prepare("fix auth");
    const candidate = k.capture(ref, prompt, keep);
    expect(k.view(ref.id).rules).toHaveLength(0);
    expect(() => k.decide(candidate, candidate.digest!, "profile")).toThrow("SCOPE");
    const edited = k.edit(candidate, { ...keep, value: "keep" });
    expect(() => k.decide(edited, candidate.digest!, "project")).toThrow("STALE");
    k.decide(edited, edited.digest!, "project");
    db.close();
    db = openDatabase(path);
    for (const [owner, project, count] of [["alice","tak",1], ["alice","else",0], ["bob","tak",0]] as const) {
      const fresh = new Missions(new SqliteStore(db), owner, project);
      const view = new Knowledge(fresh).view(fresh.prepare("another task").id);
      expect(view.rules).toHaveLength(count);
      if (count) expect(view.rules[0]?.source).toBe(candidate.source);
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("S6.1 applies a named exception only while authorized and retains the prior mandate", () => {
  const m = new Missions(new SqliteStore(setup()), "alice", "tak");
  const k = new Knowledge(m);
  const draft = m.propose(m.prepare("fix"), { result: "fix", criteria: [{ condition: "ok", method: "test" }] });
  const a = k.capture(m.confirm(draft, draft.digest!), prompt, keep);
  const b = k.decide(a, a.digest!, "project");
  const parent = k.view(b.id).rules[0]!;
  const change = k.capture(b, { origin: "correction", content: "except parse" },
    { ...keep, scope: "mission", value: "change", subject: "parse", supersedes: parent.id });
  const active = k.decide(change, change.digest!, "mission");
  expect(k.view(b.id, "parse").rules.map(r => r.rule.value)).toEqual(["change"]);
  expect(k.view(b.id, "login").rules.map(r => r.rule.value)).toEqual(["preserve"]);
  const versions = m.inspect(b.id).versions;
  expect(versions).toHaveLength(3);
  expect(versions[1]?.decisions).toEqual([parent.id]);
  k.revoke(active, k.view(b.id, "parse").rules[0]!.id);
  expect(k.view(b.id, "parse").rules[0]?.id).toBe(parent.id);
});

function setup() {
  const db = openDatabase();
  applyMigrations(db, "migrations");
  return db;
}

it("S1.2 blocks incompatible decisions without choosing by recency", () => {
  const m = new Missions(new SqliteStore(setup()), "alice", "tak");
  const k = new Knowledge(m);
  const proposal = m.propose(m.prepare("fix"), { result: "fix", criteria: [{ condition: "ok", method: "test" }] });
  const a = k.capture(m.confirm(proposal, proposal.digest!), prompt, keep);
  const b = k.capture(k.decide(a, a.digest!, "project"), { origin: "correction", content: "change API" },
    { ...keep, value: "change" });
  expect(k.view(b.id).relations[0]?.kind).toBe("conflict");
  k.decide(b, b.digest!, "project");
  expect(k.view(b.id).conflicts).toHaveLength(1);
  expect(k.view(b.id).instruction).toBeNull();
  expect(k.view(b.id).rules.map(r => r.source)).toEqual([a.source,b.source]);
});

it("uses one snapshot when another writer revokes a rule mid-inspection", () => {
  const dir = mkdtempSync(join(tmpdir(), "tak-read-"));
  const path = join(dir, "db");
  const db = openDatabase(path);
  const second = openDatabase(path);
  try {
    db.pragma("journal_mode = WAL");
    applyMigrations(db, "migrations");
    const store = new SqliteStore(db);
    const m = new Missions(store, "alice", "tak");
    const k = new Knowledge(m);
    const writer = new Knowledge(new Missions(new SqliteStore(second), "alice", "tak"));
    const candidate = k.capture(m.prepare("fix"), prompt, keep);
    const ref = k.decide(candidate, candidate.digest!, "project");
    const load = store.load.bind(store);
    store.load = (scope, id) => {
      const state = load(scope, id);
      store.load = load;
      writer.revoke(ref, candidate.decision!);
      return state;
    };
    expect(k.view(ref.id).rules).toHaveLength(1);
    expect(k.view(ref.id).rules).toHaveLength(0);
    expect(db.inTransaction).toBe(false);
  } finally {
    second.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("keeps named exceptions in the complete mandate and detects conflicts only where subjects overlap", () => {
  const m = new Missions(new SqliteStore(setup()), "alice", "tak");
  const k = new Knowledge(m);
  const draft = m.propose(m.prepare("fix"), { result: "fix", criteria: [{ condition: "ok", method: "test" }] });
  const base = k.capture(m.confirm(draft, draft.digest!), prompt, keep);
  let ref = k.decide(base, base.digest!, "project");
  for (const subject of ["parse", "login"]) {
    const item = k.capture(ref, prompt, { ...keep, subject, value: subject, supersedes: base.decision });
    ref = k.decide(item, item.digest!, "project");
  }
  expect(k.view(ref.id).instruction?.rules.map(d => d.rule.subject)).toEqual(["*", "parse", "login"]);
  const conflict = k.capture(ref, prompt, { ...keep, subject: "parse", value: "reject" });
  k.decide(conflict, conflict.digest!, "project");
  expect(k.view(ref.id).instruction).toBeNull();
  expect(k.view(ref.id, "login").instruction?.rules).toHaveLength(1);
});
