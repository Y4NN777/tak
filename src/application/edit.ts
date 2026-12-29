import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { install, source } from "../adapters/workspace.js";
import { digest } from "./missions.js";
import type { Knowledge } from "./knowledge.js";
import type { Verification } from "./verification.js";

export function prepareEdit(k: Knowledge, v: Verification, id: string, file: string) {
  const m = k.missions;
  const root = m.scope.project;
  const { head, mandate, next, criteria, fingerprint } = v.inspect(id);
  if (next !== "correct" || m.inspect(id).active?.goal.editableFile !== file ||
      criteria.length > 8 || criteria.some(c => !c.artifact || c.status === "contested")) {
    throw Error("EDIT_NOT_AUTHORIZED");
  }
  const tests = criteria.map(c => {
    if (c.check.kind !== "vitest" || !c.evidenceScope.startsWith("files:") ||
        !c.evidenceScope.slice(6).split(",").includes(file)) throw Error("UNSCOPED_CHECK");
    return { id: c.id!, method: c.method, path: c.check.file };
  });
  const inputs = new Set(tests.map(t => t.path));
  for (const c of criteria) for (const p of c.evidenceScope.slice(6).split(",")) if (p !== file) inputs.add(p);
  const measure = () => m.measure(root, "files:" + [...inputs].join(","));
  const identity = measure();
  if (!identity) throw Error("UNSCOPED_CHECK");
  const before = source(root,file);
  let after: ReturnType<typeof source> | undefined;
  function guard() {
    if (measure() !== identity || digest(source(root,file)) !== digest(after ?? before)) throw Error("WORKSPACE_CHANGED");
  }
  return {
    file, guard, original: before.text, head, fingerprint,
    policy: { file, tests, identity, limit: 1,
      effect: "Install one generated edit and execute each listed Vitest check with local permissions. Failed edits remain for review." },
    stage(dir: string) {
      writeFileSync(join(dir,file),before.text,{ flag:"wx",mode:0o600 });
    },
    apply(dir: string) {
      if (readdirSync(dir).length !== 1) throw Error("UNEXPECTED_FILES");
      const { text } = source(dir,file);
      if (text === before.text) throw Error("NO_EDIT");
      guard();
      install(root,file,before,text);
      after = source(root,file);
      if (after.text !== text) throw Error("WORKSPACE_CHANGED");
      return { file, before: digest(before.text), after: digest(text) };
    },
    async verify() {
      const current = () => {
        guard();
        const view = v.inspect(id);
        if (!after || view.head !== head || view.mandate !== mandate || !view.enabled || view.unresolved) {
          throw Error("STALE_APPROVAL");
        }
        return view;
      };
      const checks = [];
      for (const test of tests) {
        checks.push(await v.check(id,test.id,async () => { current(); }));
      }
      const view = current();
      const completion = view.next === "complete" && checks.every(c => c.outcome === "pass")
        ? v.complete(id,view.fingerprint) : null;
      return { checks, completion };
    },
  };
}
