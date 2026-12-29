import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

export function openDatabase(path = ":memory:"): Database.Database {
  const database = new Database(path);
  database.pragma("foreign_keys = ON");
  return database;
}

export function applyMigrations(database: Database.Database, directory: string): number[] {
  const files = readdirSync(directory).filter(file => /^\d+_[a-z0-9_-]+\.sql$/.test(file)).sort();
  const scripts = files.map(file => {
    const sql = readFileSync(join(directory,file),"utf8");
    return {file,sql,version:Number(file.split("_")[0]),checksum:createHash("sha256").update(sql).digest("hex")};
  });
  function pending() {
    const rows = database.prepare("SELECT version, checksum FROM schema_migrations").all() as
      Array<{version:number;checksum:string}>;
    const applied = new Map(rows.map(row=>[row.version,row.checksum]));
    return scripts.filter(({version,file,checksum})=>{
      if (!applied.has(version)) return true;
      if (applied.get(version)!==checksum) {
        throw Error(`Applied migration ${file} has changed; add a new migration instead.`);
      }
      return false;
    });
  }
  // Reopening a current store requires no writer lock. Recheck after acquiring it on upgrade.
  if (database.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations'").get()
      && !pending().length) return [];
  return database.transaction(()=>{
    database.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    const record = database.prepare("INSERT INTO schema_migrations (version,name,checksum) VALUES (?,?,?)");
    return pending().map(({version,file,sql,checksum})=>{
      database.exec(sql);
      record.run(version,file,checksum);
      return version;
    });
  }).immediate();
}
