import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { applyMigrations, openDatabase } from "../src/storage/database.js";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("SQLite migrations", () => {
  it("applies each migration once and rejects edits to applied migrations", () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-migration-test-"));
    temporaryDirectories.push(directory);
    const migrationDirectory = join(directory, "migrations");
    mkdirSync(migrationDirectory);
    const migration = join(migrationDirectory, "001_initial.sql");
    writeFileSync(migration, "CREATE TABLE example (id INTEGER PRIMARY KEY);");

    const database = openDatabase();
    try {
      expect(applyMigrations(database, migrationDirectory)).toEqual([1]);
      expect(applyMigrations(database, migrationDirectory)).toEqual([]);
      expect(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'example'").get()).toBeDefined();

      writeFileSync(migration, "CREATE TABLE changed (id INTEGER PRIMARY KEY);");
      expect(() => applyMigrations(database, migrationDirectory)).toThrow(/has changed/);
    } finally {
      database.close();
    }
  });
});

it("rolls back the whole pending batch and reuses the last valid schema",()=>{
  const dir = mkdtempSync(join(tmpdir(),"tak-pending-"));
  temporaryDirectories.push(dir);
  const db = openDatabase();
  try {
    writeFileSync(join(dir,"001_original.sql"),"CREATE TABLE preserved(id INTEGER)");
    applyMigrations(db,dir);
    writeFileSync(join(dir,"002_next.sql"),"CREATE TABLE extra(id INTEGER)");
    writeFileSync(join(dir,"003_bad.sql"),"INVALID");
    expect(()=>applyMigrations(db,dir)).toThrow();
    expect(db.prepare("SELECT version FROM schema_migrations").pluck().all()).toEqual([1]);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name='extra'").get()).toBeUndefined();
    writeFileSync(join(dir,"003_bad.sql"),"INSERT INTO preserved VALUES (1)");
    expect(applyMigrations(db,dir)).toEqual([2,3]);
  } finally {db.close();}
});
