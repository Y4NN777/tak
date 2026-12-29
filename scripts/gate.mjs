// Operator evidence is an attestation, never permission to publish.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

export function required() {
  const spec=readFileSync(new URL("../docs/SPEC.md",import.meta.url),"utf8");
  const criteria=[...spec.matchAll(/^- \[ \] \*\*(\S+)/gm)].map(match=>match[1]);
  assert.equal(criteria.length,46,"Review the IL-10 checklist");
  assert.equal(new Set(criteria).size,46);
  return [...criteria,"IL-10-baseline","IL-10-restart","P1-A-claude","P1-A-codex",
    "P1-B","P1-C","PKG-06","PKG-07","REL-02","REL-03"];
}

export function review(candidate, results) {
  assert.match(candidate,/^[a-f0-9]{64}$/);
  const pending=new Set(required());
  assert(Array.isArray(results));
  for(const row of results) {
    assert(pending.delete(row.check),"Unexpected or repeated check");
    assert.equal(row.candidate,candidate,"Evidence belongs to a different candidate");
    assert.equal(row.status,"pass",row.check+" has not passed");
    assert(typeof row.evidence==="string" && row.evidence.trim(),row.check+" needs evidence");
  }
  assert.equal(pending.size,0,"Incomplete checklist");
  return "ready-for-owner-review";
}
