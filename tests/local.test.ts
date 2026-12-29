import { expect, it } from "vitest";
import { chmodSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal } from "../src/cli/local.js";

it("reopens the private operator store with a stable project and separate session links", () => {
  const dir = mkdtempSync(join(tmpdir(), "tak-cli-"));
  try {
    const a = openLocal(dir, "tak");
    const receipt = a.missions.prepare("dogfood");
    const linked = a.missions.link(receipt, "session-a");
    a.close();
    const b = openLocal(dir, "tak");
    b.missions.link(linked, "session-b");
    expect(b.missions.inspect(receipt.id).sessions).toEqual(["session-a", "session-b"]);
    expect(b.list()).toEqual([receipt.id]);
    b.close();
    const other = openLocal(dir, "other");
    expect(other.list()).toEqual([]);
    expect(() => other.missions.inspect(receipt.id)).toThrow("UNAUTHORIZED");
    other.close();
    chmodSync(dir, 0o755);
    expect(() => openLocal(dir, "tak")).toThrow("PRIVATE");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
