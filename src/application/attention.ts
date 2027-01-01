import type {LocalAttention} from "../adapters/storage/attention.js";
import type {Review} from "../adapters/storage/requests.js";
import {z} from "zod";
import type {Control} from "./control.js";
import {digest} from "./missions.js";
import type {SqliteRequests} from "../adapters/storage/requests.js";

export const modeSchema=z.enum(["observer","companion","coach","supervised"]);
type Mode=z.infer<typeof modeSchema>;
type Section="decision"|"delegated"|"information";
interface Item {
  id:string; section:Section; action:string; mission:string|null;
  requests:string[]; sources:string[]; consequence:string; help?:string; reviewRequired?:boolean; advice?:boolean;
  deadline?:number; remainingTurns?:number; hostStop?:string;
}

const guide:Record<string,[string,string]>={
  reconcile:["A prior action may still have effects.","Inspect the operation before reconciling. Do not retry."],
  "review-goal":["Work is waiting for a mandate.","Review the proposal and confirm only the intended goal."],
  "review-link":["The request may refer to an older goal.","Review the link before assigning the new mandate."],
  "confirm-resumption":["Progress is uncertain.","Check the last turn and confirm where work continued."],
  "resolve-conflict":["Applicable decisions disagree.","Review conflicting rules before continuing."],
  "request-judgment":["A human judgment is missing.","Inspect the artifact before recording your judgment."],
  "collect-evidence":["A criterion has no current proof.","Review and authorize the named check."],
  "define-method":["No supported verification method is defined.","Choose a supported method."],
  correct:["A required check failed.","Inspect the failing evidence and choose a correction."],
  investigate:["Evidence conflicts.","Inspect the conflicting receipts."],
  complete:["Checks are satisfied but completion is unrecorded.","Review the current assessment before closing."],
  "deadline-expired":["The automatic window has closed.","Continue manually or review a new finite authorization."],
  "budget-exhausted":["The approved turn count is exhausted.","Review progress before approving more turns."],
  "repetition-limit":["Equivalent attempts reached the limit.","Inspect the failure or change the inputs."],
  "review-grant":["An old grant cannot authorize this step.","Withdraw it or review the updated scope."],
  "review-request":["A request remains unassigned.","Decide whether to answer, link or queue it."],
};

export class Attention {
  constructor(private control:Control,private requests:Pick<SqliteRequests,"list">,private list:()=>string[],
    private storage:Pick<LocalAttention,"muted"|"mute">){}

  async dismiss(id:string,approve:Review){
    const current=()=>{
      const tip=this.view("coach").find(r=>r.advice&&r.id===id);
      if(!tip) throw Error("STALE_ADVICE");
      return tip;
    };
    await approve("dismiss",current());
    this.storage.mute(id,current);
  }

  view(mode:Mode="companion"){
    modeSchema.parse(mode);
    const m=this.control.knowledge.missions;
    return m.store.snapshot(()=>{
      const rows:Item[]=[];
      const requests=this.requests.list().filter(r=>r.open);
      const add=(section:Section,action:string,mission:string|null,affected:typeof requests,
        refs:string[],reason?:string,extra:Partial<Item>={})=>{
        const ids=affected.map(r=>r.id);
        const sources=[...new Set([...(mission?[mission]:[]),...refs,...ids])];
        const [consequence,help]=guide[action]??["Review the current state.","Inspect the linked sources."];
        rows.push({id:digest([m.scope,section,action,sources]),section,action,mission,requests:ids,
          sources,consequence:reason??consequence,
          ...(mode==="supervised" && section==="decision" && {reviewRequired:true}),
          ...(mode!=="observer" && section==="decision" && {help}),...extra});
      };
      const gaps=new Map<string,typeof requests>();
      for(const request of requests){
        const mission=request.history.at(-1)?.mission??null;
        const refs=[request.events.at(-1)?.id??request.entry];
        const origin=request.events.at(-1)?.origin;
        if(mission && request.status==="interrupted" && (origin==="compact"||origin==="missing-stop")){
          const key=digest([mission,request.history.at(-1)?.intent,origin]);
          const group=gaps.get(key)??[];
          group.push(request);
          gaps.set(key,group);
          continue;
        }
        if(request.status==="queued") add("information","queued",mission,[request],refs,"Deferred for later.");
        else if(request.status==="interrupted" || request.status==="review-link" || !mission)
          add("decision",request.status==="interrupted"?"confirm-resumption":mission?"review-link":"review-request",
            mission,[request],refs);
      }
      for(const group of gaps.values()){
        const last=group[0]!.events.at(-1)!;
        add("decision","confirm-resumption",group[0]!.history.at(-1)!.mission,group,
          group.map(r=>r.events.at(-1)!.id),last.origin==="compact"?
            "Context was compacted. Check each affected request.":"A turn has no stop receipt. Check each affected request.");
      }
      for(const id of this.list()){
        const state=m.read(id);
        const s=this.control.status(id);
        const affected=requests.filter(r=>r.history.at(-1)?.mission===id);
        const unknown=state.attempts?.filter(a=>a.status==="unknown")??[];
        if(unknown.length){
          add("decision","reconcile",id,affected,unknown.map(a=>a.operation),undefined,{hostStop:s.hostStop});
          continue;
        }
        if(s.state==="blocked"){
          add("decision","resolve-conflict",id,affected,this.control.knowledge.view(id).rules.map(d=>d.id));
          continue;
        }
        if(s.state!=="active" && s.state!=="awaiting-confirmation"){
          add("information",s.state,id,affected,s.completion?[s.completion.id]:[],"Mission is "+s.state+".");
          continue;
        }
        const grant=state.grant;
        const window=grant?.deadline===undefined?{}:{deadline:grant.deadline};
        for(const pending of s.pendingChecks){
          const retry=Date.now()>=pending.retryAt;
          add(retry?"decision":"delegated",retry?"review-check":"check-pending",id,affected,
            [pending.criterion,pending.receipt],retry?"No check result arrived. Inspect before retrying.":
            "Waiting for a check result. Do not start another check.",{deadline:pending.retryAt});
        }
        const checks=s.criteria.filter(c=>c.action===s.next&&!s.pendingChecks.some(p=>p.criterion===c.id));
        if(s.pendingChecks.length&&!checks.length) continue;
        const refs=checks.flatMap(c=>[c.id!,...c.evidence]);
        if(grant && s.automaticDispatch){
          add("delegated",s.next!,id,affected,[grant.initial,...refs],
            "Only a matching host stop can use the approved budget.",{...window,remainingTurns:grant.limit-s.continuation.used});
        }else if(grant && (s.next==="correct" || s.next==="collect-evidence")){
          add("decision",s.continuation.reason??"review-grant",id,affected,[grant.initial,...refs],undefined,window);
        }else if(s.next){
          if(!checks.length) add("decision",s.next,id,affected,s.criteria.flatMap(c=>[c.id!,...c.evidence]));
          // Separate independent checks even when their visible action is identical.
          for(const c of checks) add("decision",s.next,id,affected,[c.id!,...c.evidence]);
        }
        if(mode==="coach" && checks.length && (s.next==="correct" || s.next==="investigate"))
          add("information","coach",id,affected,refs,"A check still needs attention.",
            {advice:true,help:"In your next prompt cite the failing check and specify what must stay unchanged."});
      }
      const rank=(r:Item)=>r.action==="reconcile"?0:r.section==="decision"?1:r.section==="delegated"?2:3;
      return rows.filter(r=>!r.advice||!this.storage.muted(r.id)).sort((a,b)=>rank(a)-rank(b)||(a.deadline??Infinity)-(b.deadline??Infinity));
    });
  }
}
