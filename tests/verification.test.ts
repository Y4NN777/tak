import { expect, it } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal } from "../src/cli/local.js";
import { Verification } from "../src/application/verification.js";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "tak-proof-"));
  const local = openLocal(join(dir, "state"), dir);
  const m = local.missions;
  const write = (name: string, value: string) => writeFileSync(join(dir, name), value);
  const criteria = ["api", "behavior", "negative", "docs"].map(name => {
    write(name, "A");
    write(name + ".test.ts", "test");
    return { condition: name, method: name === "docs" ? "human" : "vitest " + name + ".test.ts",
      evidenceScope: "files:" + name };
  });
  const proposal = m.propose(m.prepare("fix"), { result: "fix", constraints: ["Keep API"], criteria });
  const ref = m.confirm(proposal, proposal.digest!);
  const ids = m.inspect(ref.id).active!.goal.criteria.map(c => c.id);
  const id = (index: number) => ids[index]!;
  const close = () => { local.close(); rmSync(dir, { recursive: true, force: true }); };
  return { dir, local, m, ref, id, write, close };
}

it("S5.2–S5.3 records attributed checks, tracks dirty inputs and retains contradictions", async () => {
  const { local, ref, id, write, close, dir } = fixture();
  try {
    let outcome: "pass" | "fail" = "pass";
    const v = new Verification(local.knowledge, async () => ({ outcome, reason: "fixture" }));
    const run = () => v.check(ref.id, id(0), async () => {});
    const pass = await run();
    expect(pass).toMatchObject({ criterion: id(0), revision: 1, intentRevision: 1,
      method: "vitest api.test.ts", source: "vitest", outcome: "pass" });
    const status = () => v.inspect(ref.id).criteria[0]!.status;
    expect(status()).toBe("satisfied");
    write("api", "B");
    expect(status()).toBe("unknown");
    outcome = "fail";
    await run();
    expect(status()).toBe("failed");
    outcome = "pass";
    await run();
    expect(status()).toBe("contested");
    const reopened = openLocal(join(dir, "state"), dir);
    try {
      const view = reopened.verification.inspect(ref.id);
      expect(view.evidence).toHaveLength(3);
      expect(view.criteria[0]?.evidence).not.toContain(pass.id);
    } finally { reopened.close(); }
    await expect(v.check(ref.id, id(3), async () => {})).rejects.toThrow("METHOD");
  } finally { close(); }
});
