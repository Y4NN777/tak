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
