import type Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import type { Boundary } from "../../ports/store.js";
import type { Sessions } from "../../ports/interactive.js";
import { plan, projectEvent, type Field, type Entry, type InputField } from "../../domain/memory.js";

type Review=(action:string,details:unknown)=>Promise<void>;
interface Grant {
  generation:string; agent:string; session:string; mode:string; fields:string; expires:number; revision:string;
}
interface Saved extends Omit<Entry,"coverage"|"content"> {
  coverage:Entry["coverage"]|"forgotten"; content:string|null;
  id:string; received:number; source:string; turn:string|null;
}
interface Limit { revision:string; denied:string }

export class SqliteMemory {
  constructor(private db:Database.Database,private scope:Boundary,private sessions:Sessions) {
    db.pragma("secure_delete = ON");
    if(db.prepare("SELECT 1 FROM memory_grants WHERE expires<=? LIMIT 1").get(Date.now())) this.expire();
  }

  private expire(){
    this.db.prepare("DELETE FROM memory_grants WHERE expires<=?").run(Date.now());
  }

  private limit(){
    const row=this.db.prepare("SELECT revision,denied FROM memory_limits WHERE owner=? AND project=?")
      .get(this.scope.owner,this.scope.project) as Limit|undefined;
    return {revision:row?.revision??null,denied:JSON.parse(row?.denied??"[]") as Field[]};
  }

  private grant(key:string){
    return this.db.prepare("SELECT * FROM memory_grants WHERE owner=? AND project=? AND generation=? AND expires>?")
      .get(this.scope.owner,this.scope.project,key,Date.now()) as Grant|undefined;
  }

  private active(key:string){
    return this.sessions.list().find(s=>s.generation===key);
  }

  list(){
    return this.db.transaction(()=>{
      const grants=this.db.prepare("SELECT generation,agent,session,mode,expires FROM memory_grants WHERE owner=? AND project=? AND expires>?")
        .all(this.scope.owner,this.scope.project,Date.now());
      return {project:this.scope.project,denied:this.limit().denied,grants,
        sessions:this.sessions.list().map(({generation,agent,session,expires})=>({generation,agent,session,expires}))};
    })();
  }

  async start(key:string,mode:string,minutes:number,requested:string[],approve:Review){
    if(!Number.isInteger(minutes)||minutes<1||minutes>480) throw Error("INVALID_DURATION");
    const manual=key==="manual";
    if(manual) key=randomUUID();
    const offline={agent:"manual",session:key,expires:Date.now()+minutes*60000};
    const preview=()=>{
      const session=manual?offline:this.active(key);
      if(!session || this.grant(key)) throw Error("SESSION_UNAVAILABLE");
      const limits=this.limit();
      const fields=plan(mode,requested,limits.denied);
      if(!fields.length) throw Error("NO_ALLOWED_FIELDS");
      return {...this.scope,generation:key,agent:session.agent,session:session.session,
        mode,fields,minutes,sessionDeadline:session.expires,limits,recipient:"local only",
        notice:"Records future authorized fields, up to 128 entries. No drafts, transmission or execution. Review before sharing exports."};
    };
    const review=this.db.transaction(preview)();
    await approve("remember",review);
    return this.db.transaction(()=>{
      this.expire();
      if(this.limit().revision!==review.limits.revision || JSON.stringify(preview())!==JSON.stringify(review))
        throw Error("STALE_APPROVAL");
      const expires=Math.min(Date.now()+minutes*60000,review.sessionDeadline);
      this.db.prepare(`INSERT INTO memory_grants(generation,owner,project,agent,session,mode,fields,expires,revision)
        VALUES (?,?,?,?,?,?,?,?,?)`).run(key,this.scope.owner,this.scope.project,review.agent,review.session,
          mode,JSON.stringify(review.fields),expires,Date.now()+"."+randomUUID());
      return {...review,expires};
    }).immediate();
  }

  async deny(fields:string[],approve:Review){
    plan("A",[],fields);
    const prior=this.limit();
    await approve("restrict",{...this.scope,prior,denied:fields,effect:"Erase all conversation grants and content in this project"});
    return this.db.transaction(()=>{
      if(this.limit().revision!==prior.revision) throw Error("STALE_APPROVAL");
      const {owner,project}=this.scope;
      this.db.prepare("INSERT OR REPLACE INTO memory_limits VALUES(?,?,?,?)").run(owner,project,randomUUID(),JSON.stringify(fields));
      this.db.prepare("DELETE FROM memory_grants WHERE owner=? AND project=?").run(owner,project);
      return this.limit();
    }).immediate();
  }

  private async erase(key:string,id:string|null,approve:Review){
    const grant=this.grant(key);
    if(!grant) throw Error("NO_CONSENT");
    await approve(id?"forget":"revoke",{...this.scope,generation:key,agent:grant.agent,session:grant.session,id});
    return this.db.transaction(()=>{
      if(this.grant(key)?.revision!==grant.revision) throw Error("STALE_APPROVAL");
      // Keep routing markers for idempotency, including the source of a derived reply.
      if(id){
        const prompt=this.db.prepare(`SELECT rowid,turn FROM memory_entries
          WHERE generation=? AND id=? AND source='hook' AND field='prompt'`)
          .get(key,id) as {rowid:number;turn:string|null}|undefined;
        if(prompt){
          this.db.prepare(`UPDATE memory_entries SET content=NULL,coverage='forgotten'
            WHERE generation=? AND source='hook' AND field IN ('reply','summary') AND turn IS ?
            AND rowid>? AND rowid<COALESCE((SELECT MIN(rowid) FROM memory_entries
              WHERE generation=? AND source='hook' AND field='prompt' AND turn IS ? AND rowid>?),9223372036854775807)`)
            .run(key,prompt.turn,prompt.rowid,key,prompt.turn,prompt.rowid);
        }
      }
      const result=id?this.db.prepare("UPDATE memory_entries SET content=NULL,coverage='forgotten' WHERE generation=? AND id=?").run(key,id)
        :this.db.prepare("DELETE FROM memory_grants WHERE generation=?").run(key);
      if(!result.changes) throw Error("NOT_FOUND");
      return {removed:true};
    }).immediate();
  }
  revoke(key:string,approve:Review){return this.erase(key,null,approve);}
  forget(key:string,id:string,approve:Review){return this.erase(key,id,approve);}

  async add(key:string,field:InputField,read:()=>Promise<string>){
    const grant=this.grant(key);
    if(!grant) throw Error("NO_CONSENT");
    const text=await read();
    const coverage=this.ingest(key,field,text,null,grant.revision);
    if(!coverage) throw Error("STALE_OR_FULL");
    return {coverage};
  }

  ingest(key:string,field:InputField,value:unknown,turn:string|null,manualRevision?:string,received=Date.now(),restricted=false){
    return this.db.transaction(()=>{
      this.expire();
      const grant=this.grant(key);
      if(!grant || received<Number(grant.revision.split(".")[0])) return;
      if(grant.agent!=="manual" && !this.active(key)) return;
      if(manualRevision!==undefined && manualRevision!==grant.revision) return;
      // An unpaired stop can belong to work before consent. Never recover a denied prompt via an echo.
      if(field==="reply" && manualRevision===undefined){
        const history=this.db.prepare(`SELECT field,coverage FROM memory_entries
          WHERE generation=? AND source='hook' AND turn IS ? ORDER BY rowid`)
          .all(key,turn) as {field:string;coverage:string}[];
        const last=history.at(-1);
        const ambiguous=turn===null && history.some((e,i)=>i>0 && e.field==="prompt" && history[i-1]?.field==="prompt");
        if(!last || last.field!=="prompt" || ambiguous) value=undefined;
        else if(last.coverage!=="observed") restricted=true;
      }
      const entry=projectEvent(JSON.parse(grant.fields),field,restricted?undefined:value);
      if(restricted && entry.coverage!=="denied") entry.coverage="filtered";
      const count=this.db.prepare("SELECT count(*) FROM memory_entries WHERE generation=?").pluck().get(key);
      if(Number(count)>=128) return;
      const result=this.db.prepare(`INSERT INTO memory_entries(generation,id,received,source,turn,field,coverage,content)
        VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(generation,source,turn,field) DO NOTHING`)
        .run(key,randomUUID(),Date.now(),manualRevision===undefined?"hook":"manual",turn,entry.field,entry.coverage,entry.content??null);
      return result.changes?entry.coverage:undefined;
    }).immediate();
  }

  read(key:string,query=""){
    return this.db.transaction(()=>{
      this.expire();
      const grant=this.grant(key);
      const session=this.active(key);
      if(!grant && !session) throw Error("SESSION_UNAVAILABLE");
      const fields:Field[]=grant?JSON.parse(grant.fields):[];
      const rows=grant?this.db.prepare(`SELECT id,received,source,turn,field,coverage,content FROM memory_entries
        WHERE generation=? ORDER BY rowid`).all(key) as Saved[]:[];
      const events=rows.filter(e=>e.coverage!=="forgotten" && (!query||e.content?.toLowerCase().includes(query.toLowerCase())));
      const coverage:Record<string,string>={draft:"denied"};
      for(const field of ["prompt","reply","summary","action","result"] as const){
        coverage[field]=!fields.includes(field)?"denied":
          rows.some(e=>e.field===field && e.source==="hook" && e.coverage==="observed")?"observed":
          field==="action" || field==="result" || grant?.agent==="manual"?"unavailable":"unobserved";
      }
      return {generation:key,agent:grant?.agent??session!.agent,mode:grant?.mode??"A",
        active:!!session || grant?.agent==="manual",coverage,
        expires:grant?.expires,fields,full:rows.length>=128,events};
    }).immediate();
  }
}
