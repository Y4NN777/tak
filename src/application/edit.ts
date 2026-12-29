import { batch } from "../adapters/batch.js";
import { batchPaths,editable } from "../domain/intent.js";
import { digest } from "./missions.js";
import type { Knowledge } from "./knowledge.js";
import type { Verification } from "./verification.js";

export function prepareEdit(k: Knowledge, v: Verification, id: string, requested: string | string[], focused = false) {
  const m = k.missions;
  const root = m.scope.project;
  const { head, mandate, next, criteria, evidence, fingerprint } = v.inspect(id);
  const goal = m.inspect(id).active?.goal;
  const files = typeof requested === "string" ? [editable.parse(requested)] : batchPaths.parse(requested);
  const authorized = goal?.editableFiles ?? [goal?.editableFile];
  if (focused && criteria.some(c => {
    const last = evidence.find(e => e.id === c.evidence.at(-1));
    return !last || last.outcome === "unavailable" || !["failed","satisfied"].includes(c.status);
  })) throw Error("EVIDENCE_REQUIRED");
  if (next !== "correct" || digest(authorized) !== digest(files) ||
      criteria.length > 8 || criteria.some(c => !c.artifact || c.status === "contested")) {
    throw Error("EDIT_NOT_AUTHORIZED");
  }
  const covered = new Set<string>();
  const inputs = new Set<string>();
  const tests = criteria.map(c => {
    if (c.check.kind !== "vitest" || !c.evidenceScope.startsWith("files:")) throw Error("UNSCOPED_CHECK");
    const paths = c.evidenceScope.slice(6).split(",");
    const targets = files.filter(file => paths.some(p => file === p || file.startsWith(p+"/")));
    if (!targets.length || paths.includes(".")) throw Error("UNSCOPED_CHECK");
    for (const target of targets) covered.add(target);
    for (const path of paths) {
      if (!files.includes(path)) inputs.add(path);
    }
    inputs.add(c.check.file);
    return { id:c.id!, method:c.method, path:c.check.file, targets };
  });
  if (covered.size !== files.length) throw Error("UNSCOPED_CHECK");
  const selected = focused ? tests[criteria.findIndex(c => c.action === "correct")]!.targets : files;
  for (const file of files) if (!selected.includes(file)) inputs.add(file);
  const measure = () => m.measure(root, "files:" + [...inputs].join(","), undefined, selected);
  const identity = measure();
  if (!identity) throw Error("UNSCOPED_CHECK");
  const workspace = batch(root,selected);
  const checkInputs = () => {
    if (measure() !== identity) throw Error("WORKSPACE_CHANGED");
  };
  function guard() {
    checkInputs();
    workspace.guard();
  }
  let applied = false;
  return {
    file: typeof requested === "string" ? requested : selected,
    guard, original:workspace.original,head,fingerprint,
    policy: { files:selected, tests, identity, limit:1,
      effect:"Replace all listed files and execute each approved Vitest check with local permissions. Failed edits remain for review." },
    stage:workspace.stage,
    finish:workspace.finish,
    apply(dir:string,operation:string) {
      const edits = workspace.apply(dir,operation,checkInputs);
      applied = true;
      return edits;
    },
    async verify(operation?:string) {
      const current = () => {
        guard();
        const view = v.inspect(id);
        if (!applied || view.head !== head || view.mandate !== mandate || !view.enabled || view.unresolved) {
          throw Error("STALE_APPROVAL");
        }
        return view;
      };
      const checks = [];
      for (const test of tests) {
        checks.push(await v.check(id,test.id,async () => { current(); },operation));
      }
      const view = current();
      const completion = view.next === "complete" && checks.every(c => c.outcome === "pass")
        ? v.complete(id,view.fingerprint,operation ? {operation,head} : undefined) : null;
      return { checks, completion };
    },
  };
}
