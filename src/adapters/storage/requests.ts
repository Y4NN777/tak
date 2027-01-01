import {randomUUID} from "node:crypto";
import type Database from "better-sqlite3";
import type {Boundary} from "../../ports/store.js";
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
  constructor(private db:Database.Database,private scope:Boundary){}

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

  list(){
    const {owner,project}=this.scope;
    const rows=this.db.prepare(`SELECT r.*,o.* FROM tracked_requests r JOIN (`+origins+
      `) o ON o.entry=r.entry ORDER BY r.rowid`).all(owner,project,Date.now()) as (Origin&Span)[];
    return rows.map(({content,begin_at,end_at,...row})=>({...row,submitted:content.slice(begin_at,end_at)}));
  }
}
