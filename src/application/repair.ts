import { randomUUID } from "node:crypto";
import { decide, limits } from "../domain/repair.js";
import type { Attempt } from "../domain/turn.js";
import type { Knowledge } from "./knowledge.js";
import type { Verification } from "./verification.js";
import { prepareEdit } from "./edit.js";
import { digest } from "./missions.js";

type Edit = ReturnType<typeof prepareEdit>;
type Changes = NonNullable<Attempt["edits"]>;
export interface Round {
  run:string; approval:string; cause:string; cursor:string|null;
  max:number; repeat:number; number:number;
  feedback:{failure:string; failedTestIndexes:number[]; previous:Changes};
}
type View = ReturnType<Verification["inspect"]>;
const state = (view:View) => digest(view.criteria.map(c=>[c.id,c.artifact]));

export async function repair(k:Knowledge,id:string,v:Verification,max:number,repeat:number,
  plan:{head:number; mandate:string; assessment:string; agent:string; executable:string},
  cursor:string|null, approve:(action:string,details:unknown)=>Promise<void>,
  send:(edit:Edit,round:Round)=>Promise<string>,
  finish:(run:string,reason:string)=>void) {
  const budget = limits(max,repeat);
  const m = k.missions;
  const goal = m.inspect(id).active!.goal;
  const files = goal.editableFiles ?? goal.editableFile;
  if (!files) throw Error("EDIT_NOT_AUTHORIZED");
  const preview = prepareEdit(k,v,id,files);
  let view = v.inspect(id);
  let edit = prepareEdit(k,v,id,files,true);
  const run = randomUUID();
  const details = {run,plan,cursor,...budget,files:preview.policy.files,tests:preview.policy.tests,
    source:preview.original,identity:preview.policy.identity,
    priorTurns:m.read(id).attempts?.filter(a=>a.repair && a.status!=="not-sent").length ?? 0,
    effect:"Send focused sources and prior change digests. Apply edits and run all checks with local permissions each turn. Failed edits remain."};
  const approval = digest(details);
  await approve("repair",details);
  preview.guard();
  let previous:Changes = [];
  const seen = new Set([state(view)]);
  let equivalent = 0;
  try {
    for (let used=1; used<=max; used++) {
      if (view.head!==plan.head || view.mandate!==plan.mandate || edit.fingerprint!==view.fingerprint ||
          (used===1 && view.fingerprint!==plan.assessment)) throw Error("STALE_APPROVAL");
      const target = view.criteria.find(c=>c.action==="correct")!;
      const failure = view.evidence.find(e=>e.id===target.evidence.at(-1))!;
      cursor = await send(edit,{run,approval,cursor,...budget,number:used,cause:failure.id,
        feedback:{failure:failure.reason,failedTestIndexes:failure.failures?.slice(0,32) ?? [],previous}});
      const attempt = m.read(id).attempts!.find(a=>a.grant===run && a.repair?.number===used)!;
      previous = attempt.edits ?? [attempt.edit!];
      const {checks,completion} = await edit.verify(attempt.operation);
      const after = v.inspect(id);
      const result = checks.find(c=>c.criterion===target.id)!;
      const sameFailure = result.outcome==="fail" && result.reason===failure.reason &&
        digest(result.failures ?? [])===digest(failure.failures ?? []);
      equivalent = sameFailure ? equivalent+1 : 0;
      const key = state(after);
      const reason = decide({...budget,used,equivalent,cycle:seen.has(key),
        verified:!!completion && after.completion?.id===completion.id,
        regression:checks.some((c,i)=>c.outcome==="fail" && view.criteria[i]!.status==="satisfied"),
        uncertain:checks.some((c,i)=>c.outcome==="unavailable" || after.criteria[i]?.evidence.at(-1)!==c.id)
          || after.criteria.some((c,i)=>c.status==="contested" && view.criteria[i]?.status!=="satisfied")});
      if (!completion) finish(run,reason);
      if (reason!=="continue") return {run,used,max,repeat,reason,completion};
      seen.add(key);
      view = after;
      const next = prepareEdit(k,v,id,files,true);
      edit.guard();
      edit = next;
    }
    throw Error("INVALID_LIMIT");
  } catch (error) {
    const mission = m.read(id);
    const last = mission.attempts?.slice().reverse().find(a=>a.grant===run);
    if (last && last.repair?.reason!=="verified") finish(run,last.status==="unknown"?"unresolved-turn":
      mission.paused || mission.disabled || mission.cancelled ? "operator-stop":"inspection-required");
    throw error;
  }
}
