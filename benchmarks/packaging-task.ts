import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { openLocal } from "../src/cli/local.js";
import { prepare } from "../src/application/prepare.js";
import { render } from "../src/adapters/formats.js";

// P1-B starting revision. Only replay the affected files entries, with inert contents.
export const base = "4535228455f61715d083a8c96daf0c4adba96a4f";
export const cases = [
  {
    name:"docs", before:"docs/",
    policy:"Keep the four top-level design documents and architecture models. Exclude internal records and notes.",
    required:["docs/ARCHITECTURE.md","docs/DESIGN.md","docs/PROBLEM.md","docs/SPEC.md",
      "docs/architecture/deployment.c4","docs/architecture/interactions.c4","docs/architecture/structure.c4"],
    excluded:["docs/ai-usage/review.md","docs/architecture/notes.txt","docs/notes.md"],
  },
  {
    name:"runtime", before:"dist/src/, migrations/, fixtures/expiry/",
    policy:"Keep compiled JavaScript, its source map, numbered SQL migrations and all expiry example inputs including test templates. Exclude local state, notes and logs.",
    required:["dist/src/main.js","dist/src/main.js.map","migrations/001_initial.sql","migrations/008_interactive.sql",
      "fixtures/expiry/auth.ts","fixtures/expiry/boundary.test.ts.in","fixtures/expiry/contract.test.ts.in","fixtures/expiry/goal.json"],
    excluded:["dist/src/developer.log","fixtures/expiry/state.sqlite","migrations/notes.txt"],
  },
];
type Task = typeof cases[number];
const arms = ["native","json","markdown","toon"] as const;

export function schedule() {
  return cases.flatMap((task,i)=>(["claude","codex"] as const).flatMap((agent,j)=>{
    const order = [...arms];
    if (i!==j) order.reverse();
    return order.map(arm=>({task,agent,arm}));
  }));
}
export type Run = ReturnType<typeof schedule>[number];

export async function material({agent,arm,task}:Run) {
  const inventory = [...task.required,...task.excluded].sort().join(", ");
  const result = "Replace the npm files entries "+task.before+" for this slice only. Base Git revision "+base+".";
  const constraints = [task.policy,"Keep the package private. No tools, publication, globs or directory entries."];
  const condition = 'Return only a JSON object {"base":"<full Git revision>","private":true,"files":["<literal path>", "..."]}. Include each retained path once.';
  const summary = "Observed archive members in this slice: "+inventory;
  const pieces = [result,...constraints,condition,summary];
  let prompt:string;
  if (arm==="native") prompt = pieces.join("\n");
  else {
    const root = await mkdtemp(join(tmpdir(),"tak-pair-"));
    try {
      const local = openLocal(root,root);
      try {
        const m = local.missions;
        const draft = m.propose(m.prepare(result),{result,constraints,criteria:[{condition,method:"exact npm inventory"}]});
        const confirmed = m.confirm(draft,draft.digest!);
        local.knowledge.capture(confirmed,{origin:"progress",content:JSON.stringify({revision:base,summary})});
        const {canonical} = await prepare(local.knowledge,draft.id,{
          recipient:agent,formats:["json"],support:"configured",
        },16384);
        prompt = render(canonical,arm);
      } finally { local.close(); }
    } finally { await rm(root,{recursive:true,force:true}); }
  }
  const mandatory = pieces.every(piece=>prompt.includes(piece) || prompt.includes(JSON.stringify(piece).slice(1,-1)));
  if (!mandatory || Buffer.byteLength(prompt)>16384) throw Error("INVALID_PAYLOAD");
  return {prompt,mandatory};
}

const answer = z.strictObject({base:z.string(),private:z.boolean(),files:z.array(z.string()).max(32)});
export async function score(task:Task,text:string) {
  const invalid = {verdict:"fail",revision:false,private:false,exact:false,packed:false};
  let data;
  try { data = answer.parse(JSON.parse(text)); } catch { return invalid; }
  const revision = data.base===base;
  const exact = JSON.stringify([...data.files].sort())===JSON.stringify([...task.required].sort());
  const checks = {revision,private:data.private,exact};
  // Never use host output as command arguments, filesystem paths or package scripts.
  if (!exact || !revision || !data.private) return {...invalid,...checks};
  const cwd = await mkdtemp(join(tmpdir(),"tak-pack-"));
  try {
    for (const name of [...task.required,...task.excluded]) {
      await mkdir(join(cwd,dirname(name)),{recursive:true});
      await writeFile(join(cwd,name),"fixture");
    }
    await writeFile(join(cwd,"package.json"),JSON.stringify({
      name:"tak-pair",version:"0.0.0",private:true,files:data.files,
    }));
    const {stdout} = await promisify(execFile)("npm",["pack","--ignore-scripts","--json"],{cwd,timeout:20000});
    const paths = JSON.parse(stdout)[0].files.map((f:{path:string})=>f.path).sort();
    const packed = JSON.stringify(paths)===JSON.stringify([...task.required,"package.json"].sort());
    return {...checks,packed,verdict:packed?"pass":"fail"};
  } finally { await rm(cwd,{recursive:true,force:true}); }
}
