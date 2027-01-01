import type {SqliteMemory} from "../adapters/storage/memory.js";
import type {SqliteRequests} from "../adapters/storage/requests.js";
import type {Control} from "./control.js";

export class Prompts {
  constructor(private memory:SqliteMemory,private requests:SqliteRequests,private control:Control){}

  history(generation:string){
    const m=this.control.knowledge.missions;
    return m.store.snapshot(()=>{
      const {events,coverage,full}=this.memory.read(generation);
      const local=this.requests.list().filter(r=>r.generation===generation);
      const statuses=new Map<string,ReturnType<Control["status"]>>();
      const threads=local.map(r=>{
        const link=r.history.at(-1);
        const mission=link?.mission;
        const corrections=r.events.filter(e=>e.kind==="steer").map(e=>{
          const target=local.find(t=>t.id===e.related);
          return {event:e.id,path:e.path,request:target?.id??null,text:target?.submitted??null};
        });
        const actions=mission?(m.read(mission).attempts??[]).filter(a=>a.revision===link.intent)
          .map(a=>({operation:a.operation,cause:a.cause,status:a.status,delegated:!!a.grant,
            target:a.target,responseDigest:a.responseDigest,checks:a.repair?.checks??[]})):[];
        if(mission&&!statuses.has(mission)) statuses.set(mission,this.control.status(mission));
        const status=mission?statuses.get(mission):null;
        const evidence=status&&status.revision===link?.intent?
          status.criteria.map(c=>({criterion:c.id,status:c.status,receipts:c.evidence})):[];
        const matched=r.turn&&r.source==="hook"?events.find(e=>e.source==="hook"&&e.turn===r.turn&&
          (e.field==="reply"||e.field==="summary")&&e.content):null;
        return {id:r.id,entry:r.entry,prompt:r.submitted,response:r.offer??matched??null,corrections,mission,
          actions,evidence,outcome:r.status,open:r.open,next:r.next,path:r.path};
      });
      const samples=threads.filter(t=>t.corrections.some(c=>c.text));
      const texts=new Set(samples.flatMap(t=>t.corrections.flatMap(c=>c.text?[c.text]:[])));
      const patterns=[...texts].flatMap(text=>{
        const examples=samples.filter(t=>t.corrections.some(c=>c.text===text)).map(t=>t.id);
        const contrast=samples.filter(t=>!examples.includes(t.id)).map(t=>t.id);
        const outcomes=samples.map(t=>({request:t.id,outcome:t.outcome,actions:t.actions.map(a=>a.status)}));
        return examples.length<2?[]:[{text,examples,contrast,sample:samples.length,outcomes,
          suggestion:"Review this repeated correction before your next draft. Compare the linked outcomes first."}];
      });
      const latest=events.filter(e=>e.field==="prompt"&&e.content).at(-1)?.id;
      const reminders=threads.filter(t=>t.open).map(({id,entry,outcome,next})=>({id,outcome,next,
        reason:outcome==="queued"?"explicitly-queued":entry!==latest?"earlier-open-request":"current-request"}));
      return {generation,events,coverage,full,threads,patterns,reminders,
        uncertainty:"Only retained, explicitly linked requests. Exact repeated steering across requests. Contrast shows other corrections. Mission actions and evidence do not prove causation or a reply."};
    });
  }
}
