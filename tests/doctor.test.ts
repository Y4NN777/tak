import { expect, it } from "vitest";
import { mkdtempSync, rmSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { doctor } from "../src/cli/doctor.js";

it("I1 diagnoses local storage and manual fallback without requesting inference", async () => {
  const home = mkdtempSync(join(tmpdir(), "tk-doctor-"));
  try {
    const report = await doctor(home, join(home, "missing"));
    expect(report).toMatchObject({ storage: "ready", inference: "not-run", continuation: "manual" });
    chmodSync(home, 0o755);
    const denied = await doctor(home, join(home, "missing"));
    expect(denied.storage).toBe("unavailable");
    expect(JSON.stringify(denied)).not.toContain(home);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
