import {randomUUID} from "node:crypto";
import type Database from "better-sqlite3";
import type {Knowledge} from "../../application/knowledge.js";
import {assess} from "../../application/verification.js";
import {advance,changeKind} from "../../domain/request-path.js";
import {RequestEvents} from "./request-events.js";
import type {Interactive} from "../../application/interactive.js";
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
  constructor(private db:Database.Database,private k:Knowledge,private paths:RequestEvents,private interactive:Interactive){}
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

  private editable(id:string,mission?:string|null){
    const {current,head,events}=this.paths.read(id);
    if(current.terminal) throw Error("REQUEST_CLOSED");
    const links=this.history(id);
    const linked=links.at(-1)?.mission;
    if(linked && this.k.missions.read(linked).attempts?.some(a=>a.status==="unknown"))
      throw Error("UNRESOLVED_TURN");
    const fork=events.reverse().find(e=>e.kind==="fork");
    if(mission && fork && links.some(l=>l.revision<=fork.link_revision && l.mission===mission))
      throw Error("DISTINCT_BRANCH_MISSION_REQUIRED");
    return head;
  }

  mark(id:string,path:string,action:string,ref:string|null,approve:Review){
    const kind=changeKind.parse(action);
    const change={id:randomUUID(),kind,path,ref};
    return this.reviewed(kind,()=>{
      const request=this.source(id);
      const {current,head}=this.paths.read(id);
      const next=advance(current,change);
      const link=this.history(id).at(-1);
      const mission=link?.mission?this.k.missions.inspect(link.mission):null;
      if(mission && kind==="answer") throw Error("MISSION_EVIDENCE_REQUIRED");
      if(mission?.attempts?.some(a=>a.status==="unknown") && !["interrupt","compact","side"].includes(kind))
        throw Error("UNRESOLVED_TURN");
      if(mission?.grant && (next.terminal || kind==="queue" || kind==="fork" || kind==="interrupt"))
        throw Error("PAUSE_AUTOMATION_FIRST");
      let related=null;
      if(ref && ["side","replace","steer"].includes(kind)){
        const target=this.source(ref);
        const other=this.paths.read(ref);
        if(ref===id || (kind==="replace" && other.current.terminal)) throw Error("INVALID_REFERENCE");
        related={target,path:other.current.path,head:other.head,link:this.history(ref).at(-1)??null};
      }
      let agent=null;
      if(kind==="resume"){
        if(mission && (!this.k.view(mission.id).instruction || mission.active?.revision!==link?.intent))
          throw Error("REVIEW_LINK");
        if(ref!=="manual"){
          const session=mission && ref?this.interactive.currentSession(mission.id,ref):null;
          if(!session?.binding || !mission || session.binding.mission!==mission.id ||
            session.binding.revision!==link?.intent) throw Error("SESSION_UNAVAILABLE");
          agent=session.agent;
        }
      }
      return {request,change,head,next,related,link:link??null,missionHead:mission?.head??null,
        handoff:this.outgoing(id),agent,scope:"Request history only. No mission changes, delivery or host commands."};
    },({link})=>this.paths.append(id,change,link?.revision??0,"operator"),approve);
  }

  link(id:string,mission:string|null,approve:Review){
    return this.reviewed("link",()=>({
      project:this.scope.project,request:this.source(id),prior:this.history(id).at(-1)??null,pathHead:this.editable(id,mission),
      target:mission?this.target(mission):null,withdraws:this.outgoing(id),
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
      // A missing native turn ID is not a match across the next submitted prompt.
      const reply=entry?this.db.prepare(`SELECT r.id,r.source,r.content FROM memory_entries r
        JOIN memory_entries p ON p.generation=r.generation AND p.rowid<r.rowid
        WHERE p.id=? AND r.id=? AND r.field='reply' AND r.content IS NOT NULL
        AND (r.source='manual' OR (p.source='hook' AND r.turn IS p.turn))
        AND (r.turn IS NOT NULL OR NOT EXISTS (
          SELECT 1 FROM memory_entries n WHERE n.generation=p.generation
          AND n.field='prompt' AND n.rowid>p.rowid AND n.rowid<r.rowid))`)
        .get(request.entry,entry):null;
      if(entry && !reply) throw Error("REPLY_UNAVAILABLE");
      return {request,prior:this.proposal(id),reply,pathHead:this.editable(id)};
    },()=>{
      this.db.prepare("DELETE FROM request_offers WHERE request=?").run(id);
      if(entry) this.db.prepare("INSERT INTO request_offers VALUES(?,?)").run(id,entry);
      return {id,entry};
    },approve);
  }

  private missionView(request:ReturnType<SqliteRequests['source']>,cache=new Map<string,ReturnType<typeof assess>>()){
    const {id}=request;
    const history=this.history(id);
    const link=history.at(-1);
    const base={...request,offer:this.proposal(id),history,handoff:this.outgoing(id)};
    const unresolved={...base,commitment:null,remaining:[],open:true};
    if(!link?.mission) return {...unresolved,status:"unassigned",next:"review"};
    const state=this.k.missions.inspect(link.mission);
    if(!state.active || state.active.revision!==link.intent || state.cancelled || state.proposal)
      return {...unresolved,status:"review-link",next:"review"};
    const view=cache.get(link.mission)??assess(this.k,link.mission);
    cache.set(link.mission,view);
    return {...base,commitment:state.active.goal,open:!view.completion,
      status:view.completion?"verified":view.enabled?"active":"blocked",next:view.next,
      remaining:view.criteria.filter(c=>c.status!=="satisfied"),completion:view.completion?.id??null};
  }

  private project(request:ReturnType<SqliteRequests['source']>,cache=new Map<string,ReturnType<typeof assess>>()){
    const view=this.missionView(request,cache);
    const {current,events}=this.paths.read(request.id);
    const result={...view,events,path:current.path};
    const mission=view.history.at(-1)?.mission;
    if(mission && this.k.missions.read(mission).attempts?.some(a=>a.status==="unknown"))
      return {...result,status:"uncertain",open:true,next:"reconcile"};
    if(current.terminal) return {...result,status:current.phase,open:false,next:null};
    if(current.phase!=="working") return {...result,status:current.phase,open:true,
      next:view.status==="review-link"?"review":"confirm-resumption"};
    return result;
  }

  show(id:string){return this.k.missions.store.snapshot(()=>this.project(this.source(id)));}

  list(){
    const cache=new Map<string,ReturnType<typeof assess>>();
    return this.k.missions.store.snapshot(()=>this.sources().map(request=>this.project(request,cache)));
  }

  private outgoing(id:string){
    return this.db.prepare(`SELECT h.receipt,m.project,h.recipient,h.revision FROM request_handoffs h
      JOIN missions m ON h.recipient=m.id WHERE h.request=? AND m.owner=?`).get(id,this.scope.owner)??null;
  }

  handoff(id:string,project:string,mission:string,approve:Review){
    return this.reviewed("handoff",()=>{
      const request=this.source(id);
      const link=this.history(id).at(-1);
      if(!link?.mission || this.target(link.mission).intent!==link.intent || project===this.scope.project)
        throw Error("REVIEW_LINK");
      // Read only destination identity and revocation flags. No foreign mandate is returned.
      const target=this.db.prepare(`SELECT json_extract(m.state,'$.versions[#-1].revision') AS revision,
        p.revision AS policy FROM missions m LEFT JOIN memory_limits p ON p.owner=m.owner AND p.project=m.project
        WHERE m.owner=? AND m.project=? AND m.id=? AND json_extract(m.state,'$.proposal') IS NULL
        AND NOT coalesce(json_extract(m.state,'$.cancelled'),0)
        AND NOT EXISTS(SELECT 1 FROM json_each(p.denied) WHERE value='prompt')`)
        .get(this.scope.owner,project,mission) as {revision:number|null;policy:string|null}|undefined;
      if(!target?.revision) throw Error("HANDOFF_UNAVAILABLE");
      return {from:this.scope.project,id,link,pathHead:this.editable(id),submitted:request.submitted,expires:request.expires,
        project,mission,revision:target.revision,policy:target.policy,prior:this.outgoing(id),
        access:"One local read-only reference. Replaces the prior handoff. No grants or delivery."};
    },({revision,policy})=>{
      const receipt=randomUUID();
      this.db.prepare("INSERT OR REPLACE INTO request_handoffs VALUES(?,?,?,?,?)")
        .run(id,mission,revision,policy,receipt);
      return {receipt};
    },approve);
  }

  withdraw(id:string,approve:Review){
    return this.reviewed("withdraw",()=>{
      this.source(id);
      const prior=this.outgoing(id);
      if(!prior) throw Error("HANDOFF_UNAVAILABLE");
      return {id,prior};
    },()=>{
      this.db.prepare("DELETE FROM request_handoffs WHERE request=?").run(id);
      return {withdrawn:true};
    },approve);
  }

  incoming(){
    const rows=this.db.prepare(`SELECT h.receipt,h.recipient AS mission,h.revision,g.expires,
      e.content,r.begin_at,r.end_at FROM request_handoffs h
      JOIN tracked_requests r ON h.request=r.id JOIN memory_entries e ON e.id=r.entry
      JOIN memory_grants g ON g.generation=e.generation JOIN missions m ON m.id=h.recipient
      LEFT JOIN memory_limits p ON p.owner=m.owner AND p.project=m.project
      JOIN request_links l ON l.request=r.id AND l.revision=(SELECT max(revision) FROM request_links WHERE request=r.id)
      JOIN missions s ON l.mission=s.id
      WHERE m.owner=? AND m.project=? AND g.owner=m.owner AND g.expires>? AND h.policy IS p.revision
      AND json_extract(m.state,'$.versions[#-1].revision')=h.revision
      AND json_extract(s.state,'$.versions[#-1].revision')=l.intent
      AND json_extract(m.state,'$.proposal') IS NULL AND json_extract(s.state,'$.proposal') IS NULL
      AND NOT coalesce(json_extract(m.state,'$.cancelled'),0) AND NOT coalesce(json_extract(s.state,'$.cancelled'),0)
      ORDER BY h.rowid`).all(this.scope.owner,this.scope.project,Date.now()) as
        {receipt:string;mission:string;revision:number;expires:number;content:string;begin_at:number;end_at:number}[];
    return rows.map(({content,begin_at,end_at,...item})=>({...item,submitted:content.slice(begin_at,end_at)}));
  }
}
