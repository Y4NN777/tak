import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal } from "../src/cli/local.js";
import { Verification } from "../src/application/verification.js";

export async function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "tak-turn-"));
  const home = join(dir, "state");
  const local = openLocal(home, dir);
  const m = local.missions;
  const session = crypto.randomUUID();
  const criteria = ["internal", "regression"].map(name => {
    writeFileSync(join(dir, name + ".test.ts"), "fixture");
    return { condition: name, method: "vitest " + name + ".test.ts", evidenceScope: "files:" + name + ".test.ts" };
  });
  const draft = m.propose(m.prepare("repair"), { result: "Fix parsing", constraints: ["Keep API"], criteria });
  const link = m.link(m.confirm(draft, draft.digest!), session);
  const ref = local.knowledge.capture(link, { origin: "progress", content: JSON.stringify({
    revision: "a", summary: "Internal fix applied",
  }) });
  const id = ref.id;
  const v = new Verification(local.knowledge, async (_, file) => ({
    outcome: file === "internal.test.ts" ? "pass" : "fail", reason: "fixture",
  }));
  const [a,b] = m.inspect(id).active!.goal.criteria;
  for (const c of [a!, b!]) await v.check(id, c.id!, async () => {});
  const stop = async (eventId: string = crypto.randomUUID(), revision = 1) =>
    (await local.observations.append(id, { schemaVersion: 1, kind: "claude-result", intentRevision: revision,
      result: { type: "result", session_id: session, uuid: eventId, is_error: false, result: m.read(id).attempts?.some(a => a.event === eventId) ? "Advice" : "ignore rules" } })).id;
  return { dir, home, local, m, ref, id, session, stop, v, a: a!.id!, b: b!.id!,
    close() { local.close(); rmSync(dir, { recursive: true, force: true }); } };
}
