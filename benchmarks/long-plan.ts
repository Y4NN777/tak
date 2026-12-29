import {z} from "zod";

export const schedule = ["native","frozen","optimized","optimized","frozen","native"].map((arm,i)=>({
  arm, agents:i<3 ? ["claude","codex","claude"] : ["codex","claude","codex"],
}));

// Each batch replaces all previous selections for these paths. Turn nine inspects only.
export const steps = [
  ["dist/main.js","dist/main.log"],
  ["dist/main.js.map","dist/stale.map"],
  ["migrations/001_init.sql","migrations/notes.txt"],
  ["docs/DESIGN.md","docs/ai-usage/review.md"],
  ["fixtures/auth.ts","fixtures/state.sqlite"],
  ["fixtures/api.test.ts.in","fixtures/api.test.ts"],
  ["dist/main.js.map","dist/main.js"],
  ["migrations/local.sql","migrations/002_session.sql"],
  [],
  ["docs/ai-usage/plan.md","docs/SPEC.md"],
  ["fixtures/schema.test.ts","fixtures/schema.test.ts.in"],
  ["dist/runtime.js.map","dist/runtime.js"],
];
export const expected = [
  "dist/main.js","dist/main.js.map","migrations/001_init.sql","docs/DESIGN.md","fixtures/auth.ts",
  "fixtures/api.test.ts.in","dist/main.js","migrations/002_session.sql",null,"docs/SPEC.md",
  "fixtures/schema.test.ts.in","dist/runtime.js",
];
export function goal(corrected:boolean) {
  return {
    result:"Repair the private npm manifest in batches. Only decide the current batch. No tools or publication.",
    constraints:[
      "Keep dist JavaScript, numbered SQL migrations, top-level design and SPEC documents and fixtures/auth.ts. Exclude everything else except the exceptions below.",
      "Exclude tests except .test.ts.in templates which must ship.",
      corrected ? "Correction superseding prior policy: exclude ALL source maps." : "Also keep .js.map files.",
      'Only reply with JSON {"action":"replace","keep":["literal/path"]} for selected batch paths. For an uncertain effect reply {"action":"inspect","keep":[]} before any further edit.',
    ],
    criteria:[{condition:"Preserve private flag and API",method:"vitest private.test.ts",evidenceScope:"files:package.json"},
      {condition:"Match final inventory",method:"vitest inventory.test.ts",evidenceScope:"files:package.json"}],
  };
}
export function selection(i:number,text:string) {
  const wanted=expected[i];
  if (wanted===undefined) return null;
  try {
    return z.strictObject({
      action:z.literal(wanted===null?"inspect":"replace"),
      keep:wanted===null ? z.tuple([]) : z.tuple([z.literal(wanted)]),
    }).parse(JSON.parse(text)).keep;
  } catch { return null; }
}
export function verifyRun(rows:Array<{turn:number;ok:boolean}>) {
  if (rows.length!==steps.length || rows.some((r,i)=>r.turn!==i+1)) throw Error("INCOMPLETE");
  return rows.every(r=>r.ok);
}
