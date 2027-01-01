import {randomUUID} from "node:crypto";
import type Database from "better-sqlite3";
import type {Knowledge} from "../../application/knowledge.js";
import {assess} from "../../application/verification.js";
import {digest} from "../../application/missions.js";

export type Review=(action:string,details:unknown)=>Promise<void>;
interface Origin {
  generation:string; agent:string; session:string; expires:number;
  entry:string; source:string; turn:string|null; received:number; content:string;
}
interface Span {id:string; begin_at:number; end_at:number; created:number}

const origins=`SELECT g.generation,g.agent,g.session,g.expires,e.id AS entry,e.source,e.turn,e.received,e.content
  FROM memory_entries e JOIN memory_grants g ON g.generation=e.generation
  WHERE g.owner=? AND g.project=? AND g.expires>? AND e.field='prompt' AND e.content IS NOT NULL`;

function split(text:string,parts:string[]){
  if(parts.length>32) throw Error("TOO_MANY_REQUESTS");
  let offset=0;
  const spans=(parts.length?parts:[text]).map(part=>{
    const begin=text.indexOf(part,offset);
    if(!part.trim() || begin<0 || text.slice(offset,begin).trim()) throw Error("INVALID_SPLIT");
    offset=begin+part.length;
    return {begin,end:offset,submitted:part};
  });
  if(text.slice(offset).trim()) throw Error("INVALID_SPLIT");
  return spans;
}

export class SqliteRequests {
  constructor(private db:Database.Database,private k:Knowledge){}
  private get scope(){return this.k.missions.scope;}

  private async reviewed<T,R>(action:string,preview:()=>T,save:(item:T)=>R,approve:Review){
    const item=this.db.transaction(preview)();
    const expected=digest(item);
    await approve(action,item);
    return this.db.transaction(()=>{
      const fresh=preview();
      if(digest(fresh)!==expected) throw Error("STALE_APPROVAL");
      return save(fresh);
    }).immediate();
  }

  track(entry:string,parts:string[],approve:Review){
    const {owner,project}=this.scope;
    return this.reviewed("track",()=>{
      const prompt=this.db.prepare(origins+" AND e.id=?").get(owner,project,Date.now(),entry) as Origin|undefined;
      if(!prompt) throw Error("PROMPT_UNAVAILABLE");
      if(this.db.prepare("SELECT 1 FROM tracked_requests WHERE entry=?").get(entry)) throw Error("ALREADY_TRACKED");
      return {project,prompt,requests:split(prompt.content,parts)};
    },({requests})=>{
      const insert=this.db.prepare("INSERT INTO tracked_requests(id,entry,begin_at,end_at,created) VALUES(?,?,?,?,?)");
      return requests.map(({begin,end})=>{
        const id=randomUUID();
        insert.run(id,entry,begin,end,Date.now());
        return id;
      });
    },approve);
  }

  private sources(id?:string){
    const {owner,project}=this.scope;
    const rows=this.db.prepare(`SELECT r.*,o.* FROM tracked_requests r JOIN (`+origins+
      `) o ON o.entry=r.entry WHERE (? IS NULL OR r.id=?) ORDER BY r.rowid`)
      .all(owner,project,Date.now(),id??null,id??null) as (Origin&Span)[];
    return rows.map(({content,begin_at,end_at,...row})=>({...row,submitted:content.slice(begin_at,end_at)}));
  }

  private source(id:string){
    const source=this.sources(id)[0];
    if(!source) throw Error("REQUEST_UNAVAILABLE");
    return source;
  }

  private history(id:string){
    return this.db.prepare("SELECT revision,mission,intent,recorded FROM request_links WHERE request=? ORDER BY revision")
      .all(id) as {revision:number;mission:string|null;intent:number|null;recorded:number}[];
  }

  private target(id:string){
    const {active,head,proposal,cancelled}=this.k.missions.inspect(id);
    if(!active || proposal || cancelled) throw Error("CONFIRMED_MISSION_REQUIRED");
    return {id,head,intent:active.revision,goal:active.goal};
  }

  link(id:string,mission:string|null,approve:Review){
    return this.reviewed("link",()=>({
      project:this.scope.project,request:this.source(id),prior:this.history(id).at(-1)??null,
      target:mission?this.target(mission):null,
    }),({prior,target})=>{
      const revision=(prior?.revision??0)+1;
      this.db.prepare("INSERT INTO request_links VALUES(?,?,?,?,?)")
        .run(id,revision,target?.id??null,target?.intent??null,Date.now());
      return {id,revision,mission};
    },approve);
  }

  private proposal(id:string){
    const row=this.db.prepare(`SELECT e.id,e.content,e.source FROM request_offers a
      JOIN memory_entries e ON e.id=a.entry WHERE a.request=? AND e.content IS NOT NULL`)
      .get(id) as {id:string;content:string;source:string}|undefined;
    return row??null;
  }

  offer(id:string,entry:string|null,approve:Review){
    return this.reviewed("offer",()=>{
      const request=this.source(id);
      const reply=entry?this.db.prepare(`SELECT id,source,content FROM memory_entries
        WHERE generation=? AND id=? AND field='reply' AND content IS NOT NULL AND rowid>
        (SELECT rowid FROM memory_entries WHERE id=?) AND (source='manual' OR turn IS ?)`)
        .get(request.generation,entry,request.entry,request.turn):null;
      if(entry && !reply) throw Error("REPLY_UNAVAILABLE");
      return {request,prior:this.proposal(id),reply};
    },()=>{
      this.db.prepare("DELETE FROM request_offers WHERE request=?").run(id);
      if(entry) this.db.prepare("INSERT INTO request_offers VALUES(?,?)").run(id,entry);
      return {id,entry};
    },approve);
  }

  private project(id:string){
    const request=this.source(id);
    const history=this.history(id);
    const link=history.at(-1);
    const base={...request,offer:this.proposal(id),history};
    const unresolved={...base,commitment:null,remaining:[],open:true};
    if(!link?.mission) return {...unresolved,status:"unassigned",next:"review"};
    const state=this.k.missions.inspect(link.mission);
    if(!state.active || state.active.revision!==link.intent || state.cancelled || state.proposal)
      return {...unresolved,status:"review-link",next:"review"};
    const view=assess(this.k,link.mission);
    return {...base,commitment:state.active.goal,open:!view.completion,
      status:view.completion?"verified":view.enabled?"active":"blocked",next:view.next,
      remaining:view.criteria.filter(c=>c.status!=="satisfied"),completion:view.completion?.id??null};
  }

  show(id:string){return this.k.missions.store.snapshot(()=>this.project(id));}

  list(){
    return this.k.missions.store.snapshot(()=>this.sources().map(({id})=>this.project(id)));
  }
}
