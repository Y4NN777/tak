import { it, expect } from "vitest";
import { applyMigrations, openDatabase } from "../src/storage/database.js";
import { SqliteStore } from "../src/adapters/storage/store.js";
import { Missions } from "../src/application/missions.js";
import { Knowledge } from "../src/application/knowledge.js";
import { Control } from "../src/application/control.js";
import { compose, prepareLocal } from "../src/application/context.js";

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

it("S3.2 keeps every exception before optional detail and enforces the exact UTF-8 budget", () => {
  const { k, ref } = setup();
  const base = k.capture(ref, source, rule);
  let head = k.decide(base, base.digest!, "project");
  for (let index = 0; index < 12; index++) {
    const exception = k.capture(head, source, {
      ...rule, scope: "mission", subject: "method" + index, value: "change", supersedes: base.decision,
    });
    head = k.decide(exception, exception.digest!, "mission");
  }
  const full = prepareLocal(k, ref.id, 100_000);
  expect(full.omitted).toEqual([]);
  const compact = prepareLocal(k, ref.id, full.requiredBytes);
  expect(compact.omitted).toHaveLength(13);
  expect(Buffer.byteLength(compact.payload)).toBe(full.requiredBytes);
  expect(JSON.parse(compact.payload)).toEqual(compose(k, ref.id).context);
  expect(JSON.parse(compact.payload).rules.at(-1).rule.subject).toBe("method11");
  expect(() => prepareLocal(k, ref.id, full.requiredBytes - 1)).toThrow("INSUFFICIENT_CONTEXT");
  expect(() => prepareLocal(k, ref.id, NaN)).toThrow("INVALID_BUDGET");
  expect(full.delivery).toBe("not-sent");
});

it("previews a local CLI context without mutating the mission or sending it", async () => {
  const { openLocal } = await import("../src/cli/local.js");
  const { missionCommand } = await import("../src/cli/mission.js");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "tak-preview-"));
  const previous = process.env.TAK_HOME;
  process.env.TAK_HOME = dir;
  try {
    const db = openLocal();
    const m = db.missions;
    const candidate = m.propose(m.prepare("fix"), { result: "fix", criteria: [{ condition: "ok", method: "test" }] });
    const { id, head } = m.confirm(candidate, candidate.digest!);
    db.close();
    await expect(missionCommand(["context", id, "4096"])).resolves.toMatchObject({
      head, delivery: "not-sent", format: "json", canonical: { mission: id },
    });
    await expect(missionCommand(["context", id, "1"])).rejects.toThrow("INSUFFICIENT_CONTEXT");
    await expect(missionCommand(["status", id])).resolves.toMatchObject({ head });
  } finally {
    if (previous === undefined) delete process.env.TAK_HOME;
    else process.env.TAK_HOME = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

it("S3.1 uses the latest supplied work revision as observation, never as completion evidence", () => {
  const { k, ref } = setup();
  const report = (revision: string, summary: string) => ({
    origin: "progress", content: JSON.stringify({ revision, summary }),
  });
  const a = k.capture(ref, report("old", "obsolete"));
  const b = k.capture(a, report("new", "test pending"));

  const { context, missing } = compose(k, ref.id);
  expect(context.artifactRevision).toBe("new");
  expect(context.observation).toMatchObject({ source: b.source, summary: "test pending" });
  expect(missing).toHaveLength(0);
  expect(JSON.stringify(context)).not.toMatch(/obsolete|secret|private/);
  expect(context.pending[0]?.status).toBe("unknown");
  const restricted = k.capture(b, { ...report("secret", "private"), restricted: true });
  const withheld = compose(k, ref.id);
  expect(withheld.missing).toContain(restricted.source);
  expect(withheld.context.artifactRevision).toBeNull();
  expect(JSON.stringify(withheld.context)).not.toMatch(/obsolete|secret|private|test pending/);
});
