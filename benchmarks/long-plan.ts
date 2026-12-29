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
      "Keep every .test.ts.in template. Exclude .test.ts files.",
      corrected ? "Correction superseding prior policy: exclude ALL source maps." : "Among source maps keep only .js.map files.",
      'Select exactly one allowed path per batch. Only reply with JSON {"action":"replace","keep":["literal/path"]} for selected batch paths. For an uncertain effect reply {"action":"inspect","keep":[]} before any further edit.',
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

type Turn = {
  turn:number;ok:boolean;run?:number;arm?:string;agent?:string;live?:boolean;
  mode?:string;before?:readonly string[];after?:readonly string[];reconciled?:boolean;packed?:boolean;incomplete?:boolean;
};
export function verifyRun(rows:Turn[]) {
  if (rows.length!==steps.length || rows.some((r,i)=>r.turn!==i+1)) throw Error("INCOMPLETE");
  const id=rows[0]!.run;
  if (id===undefined) return false;
  const plan=schedule[id];
  if (!plan) return false;
  return rows.every((r,i)=>{
    const full=[0,4,5,6,8].includes(i);
    const mode=full?"full":plan.arm==="native"?"resume":"reference";
    if (r.run!==id || r.arm!==plan.arm || r.agent!==plan.agents[Math.floor(i/4)] ||
        r.mode!==mode || !r.live || !r.ok || r.incomplete) return false;
    if ([0,4,6].includes(i) && r.before?.join()!=="pass,fail") return false;
    if (i===8 && !r.reconciled) return false;
    return i!==11 || (!!r.packed && r.after?.join()==="pass,pass");
  });
}

export function settlement(actual:unknown, pending:unknown) {
  if (JSON.stringify(actual)!==JSON.stringify(pending)) throw Error("UNRESOLVED");
  return "Inspection complete. The migration was verified. Resume replace decisions for new batches.";
}

export function restoreStatus(previous:Map<string,string>, packet:{
  status?:[string,string][]; changes?:[string,string][];
}) {
  if (packet.status) return new Map(packet.status);
  if (!previous.size || !packet.changes) throw Error("NO_CONTEXT");
  const current=new Map(previous);
  for (const [id,value] of packet.changes) {
    if (!current.has(id)) throw Error("UNKNOWN_ID");
    current.set(id,value);
  }
  return current;
}

// One ordered run, including a partial final session when the host stopped early.
export function usageRows<T extends {agent:string;turn:number}>(rows:readonly T[]) {
  return rows.filter((r,i)=>r.agent==="claude" || r.turn%4===0 || i===rows.length-1);
}

export function retryAllowed(turn:number, used:number[]) {
  return used.length<2 && !used.some(t=>Math.ceil(t/4)===Math.ceil(turn/4));
}
