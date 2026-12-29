import { expect, it } from "vitest";
import { propose } from "../src/application/continuation.js";
import { fixture } from "./turn-fixture.js";

it("S4.1 targets the regression, preserving progress and allowing a bounded edit", async () => {
  const f = await fixture();
  try {
    const cause = await f.stop();
    const plan = (format?: string) => propose(f.local.knowledge, f.local.observations, f.id, cause, format);
    const p = plan();
    expect(p).toMatchObject({ target: f.b, action: "correct", session: f.session });
    expect(p.prompt).toContain("Keep API");
    expect(p.prompt).toContain("Internal fix applied");
    expect(p.prompt).not.toContain("ignore rules");
    expect(JSON.parse(p.prompt).context.preserve).toEqual([f.a]);
    expect(plan("steps").prompt).not.toBe(p.prompt);
    expect(() => plan("external-write")).toThrow("PERMISSION_REQUIRED");
    f.local.control.transition(f.ref, "pause");
    expect(() => plan()).toThrow("DISABLED");
  } finally { f.close(); }
});

it("rejects nonterminal and previous-version triggers", async () => {
  const f = await fixture();
  try {
    const action = await f.local.observations.append(f.id, { kind: "action", schemaVersion: 1,
      intentRevision: 1, subject: "parse", sessionId: f.session });
    const plan = (cause: string) => propose(f.local.knowledge, f.local.observations, f.id, cause);
    expect(() => plan(action.id)).toThrow("STOP_REQUIRED");
    const old = await f.stop();
    const draft = f.m.propose(f.ref, { ...f.m.inspect(f.id).active!.goal, constraints: ["new"] });
    f.m.confirm(draft, draft.digest!);
    expect(() => plan(old)).toThrow("STALE");
  } finally { f.close(); }
});
