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

const artifact = { schemaVersion: 1, kind: "artifact", intentRevision: 1, sessionId: "s",
  path: "src/api.ts", revision: "v2", causeId: "edit", eventId: "diff",
  before: "export function parse(s:string):number { return +s }",
  after: "export function parse(s:number):number { return s }" };

it("S2.1–S2.3 warns on the exact contract and preserves the mandate without claiming interception", async () => {
  const { local, ref, goal, close } = fixture();
  const k = local.knowledge;
  try {
    const rule = k.capture(ref, { origin: "prompt", content: "Preserve API" },
      { key: "api.signature", value: "preserve", scope: "mission" });
    let diff = await local.observations.append(ref.id, artifact);
    const report = () => local.alignment(ref.id, diff.id);
    expect(report().warnings).toEqual([]);
    const active = k.decide(rule, rule.digest!, "mission");
    expect(report().gaps).toContain("historical-intent");
    diff = await local.observations.append(ref.id, { ...artifact, intentRevision: 2, eventId: "new" });
    expect(report()).toMatchObject({ intercepted: false, gaps: ["missing-action"], warnings: [{
      status: "observed", subject: "parse", decision: rule.decision, source: rule.source, observation: diff.id,
      correction: { goal: { result: goal.result, constraints: goal.constraints }, authorized: false },
    }] });
    expect(report().warnings[0]?.correction.instruction).toMatch(/restore.*parse.*internal/i);
    const action = await local.observations.append(ref.id, { ...event, intentRevision: 2, eventId: "edit" });
    expect(local.alignment(ref.id, action.id).warnings[0]?.status).toBe("suspected");
    expect(report()).toMatchObject({ intercepted: false, gaps: [], action: action.id });
    const internal = await local.observations.append(ref.id, { ...artifact, intentRevision: 2, eventId: "i",
      after: artifact.before.replace("+s", "2") });
    expect(local.alignment(ref.id, internal.id).warnings).toEqual([]);
    const exception = k.capture(active, { origin: "correction", content: "Allow parse" },
      { key: "api.signature", value: "change", scope: "mission", subject: "parse", supersedes: rule.decision });
    k.decide(exception, exception.digest!, "mission");
    diff = await local.observations.append(ref.id, { ...artifact, intentRevision: 3, eventId: "except" });
    expect(report().warnings).toEqual([]);
    expect(() => local.alignment(ref.id, "missing")).toThrow("UNKNOWN_OBSERVATION");
  } finally { close(); }
});

it("S2.4 retains correction examples across sessions without granting authority", async () => {
  const { Discovery } = await import("../src/application/discovery.js");
  const { local, dir, ref, close } = fixture();
  const k = local.knowledge;
  const other = openLocal(dir, "unrelated");
  const same = openLocal(dir, "project");
  try {
    const evidence = { example: "Keep parse(s:string)", counterexample: "Replace parse(s:string) by parse(n:number)" };
    const correction = { origin: "correction", content: "Preserve the public API in this project", evidence };
    expect(() => k.capture(ref, { ...correction, origin: "agent" })).toThrow();
    const first = await new Discovery(k).run(k.capture(ref, correction));
    const second = await new Discovery(k).run(k.capture(first, correction));
    const view = same.knowledge.view(ref.id);
    expect(view.rules).toEqual([]);
    expect(view.candidates[0]).toMatchObject({ source: first.source, sourceRevision: 1,
      evidence, rule: { scope: "project" } });
    expect(view.relations).toContainEqual(expect.objectContaining({ kind: "duplicate", sources: [first.source, second.source] }));
    const rejected = k.revoke(second, first.decision!);
    expect(k.view(ref.id).rules).toEqual([]);
    const candidate = k.view(ref.id).candidates[0]!;
    k.decide({ ...rejected, decision: candidate.id }, candidate.digest, "project");
    expect(same.knowledge.view(same.missions.prepare("next").id).rules).toHaveLength(1);
    expect(other.knowledge.view(other.missions.prepare("next").id).rules).toEqual([]);
  } finally { same.close(); other.close(); close(); }
});

it("exposes read-only observation history and scoped reports through mission commands", async () => {
  const { missionCommand } = await import("../src/cli/mission.js");
  const { vi } = await import("vitest");
  const { dir, close } = fixture();
  vi.stubEnv("TAK_HOME", dir);
  const local = openLocal();
  try {
    const m = local.missions;
    const p = m.propose(m.prepare("fix"), { result: "fix", criteria: [{ condition: "pass", method: "test" }] });
    const ref = m.link(m.confirm(p, p.digest!), "s");
    const a = await local.observations.append(ref.id, event);
    expect(await missionCommand(["observations", ref.id])).toEqual([a]);
    expect(await missionCommand(["align", ref.id, a.id])).toMatchObject({
      gaps: ["unknown-identity", "missing-artifact"], intercepted: false,
    });
    await expect(missionCommand(["align", ref.id, "bad"])).rejects.toThrow("INVALID_INPUT");
  } finally { local.close(); vi.unstubAllEnvs(); close(); }
});

it("reports earlier gaps until late events fill them", async () => {
  const { local, ref, close } = fixture();
  try {
    const append = (input: unknown) => local.observations.append(ref.id, input);
    await append({ ...event, eventId: "edit", sequence: 2 });
    const third = await append({ ...event, eventId: "third", sequence: 3 });
    const gaps = () => local.alignment(ref.id, third.id).gaps;
    expect(gaps()).toContain("missing-predecessor");
    await append({ ...event, eventId: "first", sequence: 1 });
    expect(gaps()).not.toContain("missing-predecessor");
  } finally { close(); }
});

it("does not attribute multiple edits to a single named action", async () => {
  const { local, ref, close } = fixture();
  try {
    await local.observations.append(ref.id, { ...event, eventId: "edit" });
    const multiple = await local.observations.append(ref.id,
      { ...artifact, after: artifact.after + "\nexport function extra():void {}" });
    expect(local.alignment(ref.id, multiple.id).gaps).toContain("missing-action");
  } finally { close(); }
});

it("does not apply a later project obligation to an earlier diff in another mission", async () => {
  const { local, ref, close } = fixture();
  try {
    const diff = await local.observations.append(ref.id, artifact);
    const k = local.knowledge;
    const p = k.capture(local.missions.prepare("another task"), { origin: "prompt", content: "Preserve API" },
      { key: "api.signature", value: "preserve", scope: "project" });
    k.decide(p, p.digest!, "project");
    const historical = local.alignment(ref.id, diff.id);
    expect(historical.warnings).toEqual([]);
    expect(historical.gaps).toContain("changed-rules");
    const fresh = await local.observations.append(ref.id, { ...artifact, eventId: "new" });
    expect(local.alignment(ref.id, fresh.id).warnings).toHaveLength(1);
  } finally { close(); }
});
