import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

interface AppliedMigration {
  checksum: string;
}

export function openDatabase(path = ":memory:"): Database.Database {
  const database = new Database(path);
  database.pragma("foreign_keys = ON");
  return database;
}

export function applyMigrations(database: Database.Database, directory: string): number[] {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const files = readdirSync(directory)
    .filter((file) => /^\d+_[a-z0-9_-]+\.sql$/.test(file))
    .sort();
  const appliedVersions: number[] = [];

  for (const file of files) {
    const version = Number(file.slice(0, file.indexOf("_")));
    const sql = readFileSync(join(directory, file), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const existing = database
      .prepare("SELECT checksum FROM schema_migrations WHERE version = ?")
      .get(version) as AppliedMigration | undefined;

    if (existing) {
      if (existing.checksum !== checksum) {
        throw new Error(`Applied migration ${file} has changed; add a new migration instead.`);
      }
      continue;
    }

    const apply = database.transaction(() => {
      database.exec(sql);
      database
        .prepare("INSERT INTO schema_migrations (version, name, checksum) VALUES (?, ?, ?)")
        .run(version, file, checksum);
    });
    apply.immediate();
    appliedVersions.push(version);
  }

  return appliedVersions;
}
