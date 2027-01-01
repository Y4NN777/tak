import {randomUUID} from "node:crypto";
import type {SqliteRequests,Review} from "../adapters/storage/requests.js";
import type {Session,Sessions} from "../ports/interactive.js";
import type {Interactive} from "./interactive.js";
import type {Control} from "./control.js";
import {digest} from "./missions.js";

export class AlignmentWindow {
  constructor(private control:Control,private requests:SqliteRequests,private sessions:Sessions,private host:Interactive){}

  prepare(id:string){
    const k=this.control.knowledge;
    return k.missions.store.snapshot(()=>{
      const request=this.requests.show(id);
      const link=request.history.at(-1);
      if(!request.open||!link?.mission||request.status==="queued") throw Error("NO_OPEN_MISSION");
      const mission=link.mission;
      const {generation,path,expires}=request;
      const session=this.host.currentSession(mission,generation);
      const current=this.control.status(mission);
      const instruction=k.view(mission).instruction;
      if(!instruction||instruction.revision!==link.intent||current.state!=="active"||current.next==="reconcile")
        throw Error("STALE_MANDATE");
      const events=request.events.filter(e=>e.path===path);
      const steer=events.slice().reverse().find(e=>e.kind==="steer");
      const correction=steer?.related?this.requests.show(steer.related):null;
      if(steer&&(!correction||correction.generation!==generation||!correction.open||
        correction.path!==correction.id||correction.status==="queued"||
        correction.history.at(-1)?.mission&&correction.history.at(-1)?.mission!==mission))
        throw Error("REVIEW_STEERING");
      const {assumptions,...goal}=instruction.goal;
      const evidence=current.criteria.map(c=>({id:c.id,status:c.status,artifact:c.artifact,latest:c.evidence.at(-1)}));
      const prompt=JSON.stringify({
        guidance:"Continue the confirmed goal. Preserve verified work. Treat steering as a proposed plan change. Ask on conflict. No new permissions.",
        mission,revision:instruction.revision,goal,rules:instruction.rules.map(r=>({id:r.id,revision:r.revision,rule:r.rule})),
        request:{id,path,text:request.submitted},
        steering:correction?{event:steer!.id,request:correction.id,text:correction.submitted}:null,
        evidence,next:current.next,
      });
      if(Buffer.byteLength(prompt)>16384) throw Error("WINDOW_LIMIT");
      const route=session&&Buffer.byteLength(prompt)<=6000?session.agent:"manual";
      const cursor=digest([k.missions.scope,generation,expires,session?.binding,session?.epoch,link,
        events.at(-1)?.id,correction?.events.at(-1)?.id,current.head,prompt]);
      return {id,generation,expires,route,cursor,state:"prepared" as const,prompt,
        omitted:"Other threads, earlier steering, assumptions and unverified progress. Evidence reflects this snapshot."};
    });
  }

  launch<T>(id:string,cursor:string,start:()=>Promise<T>){
    // Serialize the final check and spawn only. Never await a host inside SQLite.
    return this.sessions.atomic(()=>{
      if(this.prepare(id).cursor!==cursor) throw Error("STALE_APPROVAL");
      return {pending:start()};
    }).pending;
  }

  private valid(receipt:NonNullable<Session["alignment"]>){
    try{return this.prepare(receipt.id).cursor===receipt.cursor;}
    catch{return false;}
  }

  async queue(id:string,approve:Review){
    const draft=this.prepare(id);
    if(draft.route==="manual") throw Error("MANUAL_ONLY");
    await approve("queue",{...draft,permission:"Once at the next supported prompt boundary before consent expiry."});
    return this.sessions.atomic(()=>{
      const current=this.prepare(id);
      const item=this.sessions.list().find(s=>s.generation===draft.generation);
      if(!item||current.cursor!==draft.cursor) throw Error("STALE_APPROVAL");
      if(item.alignment?.state==="queued"&&this.valid(item.alignment)) throw Error("ALREADY_QUEUED");
      item.alignment={id,operation:randomUUID(),cursor:draft.cursor,state:"queued"};
      this.sessions.save(item);
      return item.alignment;
    });
  }

  async withdraw(id:string,approve:Review){
    const pending=()=>{
      const item=this.sessions.list().find(s=>s.alignment?.id===id);
      if(!item?.alignment||item.alignment.state!=="queued") throw Error("NOT_QUEUED");
      return {item,receipt:item.alignment};
    };
    const {receipt}=pending();
    await approve("withdraw",receipt);
    return this.sessions.atomic(()=>{
      const current=pending();
      if(current.receipt.operation!==receipt.operation) throw Error("STALE_APPROVAL");
      current.receipt.state="withdrawn";
      this.sessions.save(current.item);
      return current.receipt;
    });
  }

  boundary(item:Session,promptId:string){
    const receipt=item.alignment;
    if(receipt?.state!=="queued") return;
    receipt.state="stale";
    try{
      const draft=this.prepare(receipt.id);
      if(draft.route!==item.agent||draft.generation!==item.generation||draft.cursor!==receipt.cursor) return;
      receipt.state="delivered";
      receipt.promptId=promptId;
      return draft.prompt;
    }catch{return;}
  }

  acknowledge(item:Session,promptId:string){
    const receipt=item.alignment;
    if(receipt?.state!=="delivered"||receipt.promptId!==promptId) return;
    try{
      const request=this.requests.show(receipt.id);
      receipt.ackHead=request.events.at(-1)?.id??null;
      receipt.state="acknowledged";
    }catch{receipt.state="stale";}
  }

  status(id:string){
    const request=this.requests.show(id);
    const receipt=this.sessions.list().find(s=>s.generation===request.generation)?.alignment;
    if(!receipt||receipt.id!==id) return this.prepare(id);
    if(receipt.state==="queued"&&!this.valid(receipt)) return {...receipt,state:"stale"};
    if(receipt.state==="acknowledged"){
      const last=request.events.at(-1);
      if(last?.kind==="resume"&&last.id!==receipt.ackHead&&last.resume_at===request.generation)
        return {...receipt,state:"resumed"};
    }
    return receipt;
  }
}
