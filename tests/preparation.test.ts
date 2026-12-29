import { expect, it } from "vitest";
import { openLocal } from "../src/cli/local.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepare } from "../src/application/prepare.js";

export const profile = { recipient: "operator", formats: ["json"], support: "configured" };

export function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "tak-prepare-"));
  const local = openLocal(dir, "project");
  const m = local.missions;
  const proposal = m.propose(m.prepare("private original"), {
    result: "Fix parsing", constraints: ["Preserve signatures"],
    criteria: [{ condition: "API stable", method: "compare" }],
  });
  const ref = m.confirm(proposal, proposal.digest!);
  return { dir, local, ref };
}

it("prepares a deterministic bounded instruction without raw history or credentials", async () => {
  const { dir, local, ref } = fixture();
  try {
    const { knowledge: k } = local;
    const src = k.capture(ref, { origin: "prompt", content: "raw source" },
      { key: "api", scope: "mission", value: "preserve" });
    k.decide(src, src.digest!, "mission");
    const a = await prepare(k, ref.id, profile, 65536);
    expect(a).toEqual(await prepare(k, ref.id, profile, 65536));
    expect(a.payload).toContain("Preserve signatures");
    expect(a.payload).toContain("API stable");
    expect(a.payload).not.toMatch(/private original|raw source/);
    expect(a.canonical.instruction).toMatch(/pending/);
    const compact = await prepare(k, ref.id, profile, a.bytes - 1);
    expect(compact.omitted).toEqual([src.decision]);
    await expect(prepare(k, ref.id, profile, compact.bytes - 1)).rejects.toThrow("INSUFFICIENT_CONTEXT");
    await expect(prepare(k, ref.id, { ...profile, tokenizer: "o200k_base", maxTokens: 1 }, 65536))
      .rejects.toThrow("INSUFFICIENT_CONTEXT");
  } finally {
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
