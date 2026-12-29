import { expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal } from "../src/cli/local.js";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "tak-observe-"));
  const local = openLocal(dir, "project");
  const m = local.missions;
  const goal = { result: "Fix parsing", constraints: ["Keep validation"],
    criteria: [{ condition: "Pass tests", method: "npm test" }] };
  const proposal = m.propose(m.prepare("repair"), goal);
  const ref = m.link(m.confirm(proposal, proposal.digest!), "s");
  return { dir, local, ref, goal, close() { local.close(); rmSync(dir, { recursive: true, force: true }); } };
}
const event = { schemaVersion: 1, intentRevision: 1, sessionId: "s", kind: "action", subject: "parse" };

it("persists late observations, deduplicates only known events and rejects mismatched lineage", async () => {
  const { dir, local, ref, goal, close } = fixture();
  const second = openLocal(dir, "project");
  const other = openLocal(dir, "other");
  try {
    const m = local.missions;
    const p = m.propose(ref, { ...goal, result: "revised" });
    m.confirm(p, p.digest!);
    const record = (input: unknown) => local.observations.append(ref.id, input);
    const known = { ...event, eventId: "e" };
    const a = await record(known);
    expect(a.intentRevision).toBe(1);
    expect(await second.observations.append(ref.id, known)).toEqual(a);
    await expect(record({ ...known, subject: "other" })).rejects.toThrow("EVENT_COLLISION");
    await expect(record({ ...event, sessionId: "unlinked" })).rejects.toThrow("UNLINKED");
    await expect(record({ ...event, intentRevision: 3 })).rejects.toThrow("UNKNOWN_INTENT");
    await expect(record({ ...event, contextId: crypto.randomUUID() })).rejects.toThrow("UNAUTHORIZED");
    await expect(other.observations.append(ref.id, event)).rejects.toThrow("UNAUTHORIZED");
    expect(() => other.observations.list(ref.id)).toThrow("UNAUTHORIZED");
    expect((await record(event)).id).not.toBe((await record(event)).id);
    expect(second.observations.list(ref.id)).toHaveLength(3);
    expect(m.inspect(ref.id).head).toBe(ref.head + 2);
  } finally { second.close(); other.close(); close(); }
});
