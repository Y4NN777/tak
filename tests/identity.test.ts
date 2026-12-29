import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, expect } from "vitest";
import { identity } from "../src/adapters/identity.js";

it("S5.2 fingerprints dirty content, new files, paths and the test itself", () => {
  const root = mkdtempSync(join(tmpdir(), "tk-art-"));
  try {
    mkdirSync(join(root, "src"));
    const write = (file: string, value: string) => writeFileSync(join(root, file), value);
    write("src/a", "A");
    write("api.test.ts", "test");
    const current = () => identity(root, "files:src", "api.test.ts");
    const a = current();
    expect(a).toHaveLength(64);
    write("notes", "ignored");
    expect(current()).toBe(a);
    write("src/a", "B");
    expect(current()).not.toBe(a);
    write("src/a", "A");
    write("src/new", "");
    expect(current()).not.toBe(a);
    rmSync(join(root, "src/new"));
    write("api.test.ts", "edited");
    expect(current()).not.toBe(a);
    expect(identity(root, "files:missing")).toBeNull();
    expect(identity(root, "files:../")).toBeNull();
    symlinkSync(root, join(root, "src/link"));
    expect(current()).toBeNull();
    expect(identity(root, "files:src/link/notes")).toBeNull();
  } finally { rmSync(root, { recursive: true, force: true }); }
});
