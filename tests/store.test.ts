import { it, expect } from "vitest";
import { SqliteStore } from "../src/adapters/storage/store.js";
import { applyMigrations, openDatabase } from "../src/storage/database.js";

it("serializes mission changes and replays only identical receipts after commit", () => {
  const db = openDatabase();
  applyMigrations(db, "migrations");
  const store = new SqliteStore(db);
  const scope = { owner: "alice", project: "tak" };
  const write = (value: string, fail = false) => store.write(scope, "request", { value }, () => {
    store.save(scope, "mission", { value });
    if (fail) throw Error("rollback");
    return { id: "mission", head: 1 };
  });
  expect(() => write("one", true)).toThrow("rollback");
  expect(() => store.load(scope, "mission")).toThrow("UNAUTHORIZED");
  const result = write("one");
  expect(write("one", true)).toEqual(result);
  expect(() => write("two")).toThrow("CONFLICT");
  expect(store.load(scope, "mission")).toEqual({ value: "one" });
  expect(() => store.load({ ...scope, project: "other" }, "mission")).toThrow("UNAUTHORIZED");
  expect(() => store.write(scope, "other", {}, () => {
    store.save({ ...scope, owner: "bob" }, "mission", {});
    return result;
  })).toThrow("UNAUTHORIZED");
  db.close();
});
