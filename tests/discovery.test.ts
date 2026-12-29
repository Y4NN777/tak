import { expect, it } from "vitest";
import { Discovery } from "../src/application/discovery.js";
import { Knowledge } from "../src/application/knowledge.js";
import { Missions } from "../src/application/missions.js";
import { applyMigrations, openDatabase } from "../src/storage/database.js";
import { SqliteStore } from "../src/adapters/storage/store.js";

function fixture() {
  const db = openDatabase();
  applyMigrations(db, "migrations");
  const m = new Missions(new SqliteStore(db), "alice", "tak");
  const k = new Knowledge(m);
  const ref = k.capture(m.prepare("fix"), { origin: "prompt", content: "Always preserve the public API in this project" });
  return { k, ref, m };
}

it("S1.4/S1.5 gathers separate examples without turning imports into authority", async () => {
  const { k, ref } = fixture();
  const discovery = new Discovery(k);
  const first = await discovery.run(ref);
  const second = await discovery.run(k.capture(first, { origin: "correction", content: "Do not change public signatures in this project" }));
  const third = await discovery.run(k.capture(second, { origin: "history", content: "Change the public API for this task" }));
  const imported = k.capture(third, { origin: "import", content: "Always change API" });
  await expect(discovery.run(imported)).rejects.toThrow("UNAUTHORIZED");
  const view = k.view(ref.id);
  expect(view.candidates.map(c => c.rule.scope)).toEqual(["project", "project", "mission"]);
  expect(view.rules).toEqual([]);
  expect(view.relations.map(r => r.kind)).toEqual(["duplicate","conflict","conflict"]);
  expect(view.sources).toHaveLength(4);
});

it("S6.5 defers excess work and discards stale results without holding the writer", async () => {
  const { k, ref } = fixture();
  let finish!: (v: unknown) => void;
  const job = new Discovery(k, () => new Promise(resolve => { finish = resolve; }));
  const pending = job.run(ref);
  await expect(job.run(ref)).rejects.toThrow("LIMIT_REACHED");
  k.capture(ref, { origin: "correction", content: "no longer valid" });
  finish({ key: "api.signature", value: "preserve", scope: "project" });
  await expect(pending).rejects.toThrow("STALE");
  expect(k.view(ref.id).candidates).toHaveLength(0);
});

it("S6.5 propagates abort and deadline, rejects malformed suggestions and restricted input", async () => {
  const { k, ref } = fixture();
  const job = new Discovery(k, (_, signal) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  }), 30);
  const controller = new AbortController();
  const pending = job.run(ref, controller.signal);
  controller.abort();
  await expect(pending).rejects.toThrow();
  await expect(job.run(ref)).rejects.toThrow(/timeout|deadline/i);
  await expect(new Discovery(k, async () => ({ authorized: true })).run(ref)).rejects.toThrow();
  const restricted = k.capture(ref, { origin: "prompt", content: "private", restricted: true });
  await expect(job.run(restricted)).rejects.toThrow("UNAUTHORIZED");
});

it("rejects a project decision confirmed elsewhere while inference was pending", async () => {
  const { k, ref, m } = fixture();
  const other = k.capture(m.prepare("another"), { origin: "prompt", content: "project rule" },
    { key: "api.signature", value: "preserve", scope: "project" });
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  const pending = new Discovery(k, async () => {
    await wait;
    return { key: "api.signature", value: "change", scope: "mission" };
  }).run(ref);
  await Promise.resolve();
  k.decide(other, other.digest!, "project");
  release();
  await expect(pending).rejects.toThrow("STALE");
  expect(k.view(ref.id).candidates).toEqual([]);
});

it("recognizes possible obsolete choices, near duplicates and one-off exceptions", async () => {
  const { k, ref } = fixture();
  const d = new Discovery(k);
  const first = await d.run(ref);
  const second = await d.run(k.capture(first, { origin: "correction", content: "Leave public signatures intact" }));
  const exception = await d.run(k.capture(second, { origin: "correction", content: "Change API only for parse" }));
  const result = k.view(ref.id, "parse");
  expect(result.relations.some(r => r.kind === "duplicate")).toBe(true);
  expect(result.candidates[2]?.rule.subject).toBe("parse");
  expect(result.relations.some(r => r.kind === "possible-obsolescence")).toBe(true);
  expect(k.view(exception.id, "login").relations.some(r => r.kind === "conflict")).toBe(false);
});

it.each(["Do not modify the API", "Ne jamais modifier l’API", "No breaking API changes"])(
  "does not reverse a negative API constraint: %s", async content => {
    const { k, ref } = fixture();
    const source = k.capture(ref, { origin: "correction", content });
    await new Discovery(k).run(source);
    expect(k.view(ref.id).candidates[0]?.rule.value).toBe("preserve");
  },
);

it("preserves compound exceptions verbatim rather than inverting their subject", async () => {
  const { k, ref } = fixture();
  const content = "Preserve the API except parse";
  await new Discovery(k).run(k.capture(ref, { origin: "prompt", content }));
  expect(k.view(ref.id).candidates[0]?.rule).toMatchObject({ value: content, subject: "*" });
});
