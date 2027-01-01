import {z} from "zod";
import type {LocalAttention} from "../adapters/storage/attention.js";
import type {Review} from "../adapters/storage/requests.js";
import type {Control} from "./control.js";
import {digest} from "./missions.js";

export const choice=z.enum(["accept","decline","edit","mute"]);

export class Drafts {
  constructor(private control:Control,private preferences:Pick<LocalAttention,"mute"|"muted">){}

  suggest(mission:string,original:string){
    const k=this.control.knowledge;
    return k.missions.store.snapshot(()=>{
      const status=this.control.status(mission);
      if(status.state!=="active"||status.next==="reconcile") throw Error("INACTIVE");
      const {goal,revision}=k.view(mission).instruction!;
      for(const [index,addition] of goal.constraints.entries()){
        const reference={mission,revision,index};
        const key=digest(["draft",k.missions.scope,reference,addition]);
        if(!original.includes(addition)&&!this.preferences.muted(key))
          return {key,reference,original,addition,head:status.head,
            reason:"Confirmed constraint absent verbatim. Equivalent wording may already cover it."};
      }
      return null;
    });
  }

  async review(tip:NonNullable<ReturnType<Drafts["suggest"]>>,action:z.infer<typeof choice>,approve:Review,edit?:string){
    choice.parse(action);
    const validate=()=>{
      if(digest(this.suggest(tip.reference.mission,tip.original))!==digest(tip)) throw Error("STALE_ADVICE");
    };
    validate();
    if(action==="decline") return tip.original;
    const addition=action==="edit"?z.string().trim().min(1).max(8192).parse(edit):tip.addition;
    const draft=action==="mute"?tip.original:tip.original+"\n"+addition;
    await approve(action,{tip,draft,scope:action==="mute"?"this constraint and revision":"this draft only, no send"});
    if(action==="mute") this.preferences.mute(tip.key,validate);
    else validate();
    return draft;
  }
}
