import {randomUUID} from "node:crypto";
import type Database from "better-sqlite3";
import {advance,initial,type Change,type PathState} from "../../domain/request-path.js";

interface StoredEvent {
  id:string;kind:Change["kind"];origin:string;recorded:number;previous_path:string;
  related:string|null;parent:string|null;resume_at:string|null;link_revision:number;state:string;
}

export class RequestEvents {
  constructor(private db:Database.Database){}

  read(request:string){
    const rows=this.db.prepare(`SELECT * FROM request_events WHERE request=? ORDER BY rowid`)
      .all(request) as StoredEvent[];
    const events=rows.map(({state,...row})=>({...row,path:(JSON.parse(state) as PathState).path}));
    const last=rows.at(-1);
    const current:PathState=last?JSON.parse(last.state):initial(request);
    return {events,current,head:last?.id??null};
  }

  // Called inside the hook transaction. Only the latest link to this exact mandate counts.
  gap(mission:string,intent:number,reason:"compact"|"missing-stop"){
    const links=this.db.prepare(`SELECT l.request,l.revision FROM request_links l
      JOIN tracked_requests r ON r.id=l.request JOIN memory_entries e ON e.id=r.entry
      JOIN memory_grants g ON g.generation=e.generation
      WHERE l.mission=? AND l.intent=? AND g.expires>? AND NOT EXISTS
      (SELECT 1 FROM request_links newer WHERE newer.request=l.request AND newer.revision>l.revision)`)
      .all(mission,intent,Date.now()) as {request:string;revision:number}[];
    for(const {request,revision} of links){
      const {current,events}=this.read(request);
      if(current.terminal || current.phase==="queued" || events.at(-1)?.origin===reason) continue;
      this.append(request,{id:randomUUID(),kind:reason==="compact"?"compact":"interrupt",
        path:current.path,ref:null},revision,reason);
    }
  }

  append(request:string,change:Change,revision:number,origin:string){
    const {current}=this.read(request);
    const state=advance(current,change);
    const {id,kind,path,ref}=change;
    this.db.prepare(`INSERT INTO request_events
      (id,request,kind,origin,recorded,previous_path,related,parent,resume_at,link_revision,state)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(id,request,kind,origin,Date.now(),path,
      ["side","replace","steer"].includes(kind)?ref:null,kind==="fork"?ref:null,
      kind==="resume"?ref:null,revision,JSON.stringify(state));
    if(kind==="fork"){
      // Start with no inherited verification, offer, or cross-project reference.
      this.db.prepare("INSERT INTO request_links VALUES(?,?,NULL,NULL,?)").run(request,revision+1,Date.now());
      this.db.prepare("DELETE FROM request_offers WHERE request=?").run(request);
    }
    if(state.terminal) this.db.prepare("DELETE FROM request_handoffs WHERE request=?").run(request);
    return state;
  }
}
