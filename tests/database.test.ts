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

it.each(["future","gap","renamed"])("refuses %s migration history before any write", kind => {
  const dir = mkdtempSync(join(tmpdir(),"tak old core "));
  temporaryDirectories.push(dir);
  const db = openDatabase();
  try {
    for (const n of [1,2]) writeFileSync(join(dir,`00${n}_step.sql`),`CREATE TABLE item${n}(id INTEGER)`);
    applyMigrations(db,dir);
    if (kind === "future") db.exec("UPDATE schema_migrations SET version=3 WHERE version=2");
    if (kind === "gap") db.exec("DELETE FROM schema_migrations WHERE version=1");
    if (kind === "renamed") db.exec("UPDATE schema_migrations SET name='unknown' WHERE version=1");
    db.pragma("query_only=ON");
    expect(()=>applyMigrations(db,dir)).toThrow("INCOMPATIBLE_SCHEMA");
  } finally { db.close(); }
});

it("does not initialize an unrelated store or an empty migration bundle",()=>{
  const dir = mkdtempSync(join(tmpdir(),"tak incomplete "));
  temporaryDirectories.push(dir);
  const db = openDatabase();
  try {
    expect(()=>applyMigrations(db,dir)).toThrow("INCOMPATIBLE_SCHEMA");
    writeFileSync(join(dir,"001_first.sql"),"CREATE TABLE item(id INTEGER)");
    db.exec("CREATE TABLE unrelated(id INTEGER)");
    expect(()=>applyMigrations(db,dir)).toThrow("INCOMPATIBLE_SCHEMA");
    expect(db.prepare("SELECT name FROM sqlite_master").pluck().all()).toEqual(["unrelated"]);
  } finally { db.close(); }
});
