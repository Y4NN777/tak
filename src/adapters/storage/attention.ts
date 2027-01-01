import {z} from "zod";
import type Database from "better-sqlite3";
import type {Control} from "../../application/control.js";
import type {Review} from "./requests.js";

export const cohortSchema=z.enum(["native","tak","demo"]);
type Cohort=z.infer<typeof cohortSchema>;
export const coverageSchema=z.enum(["complete","partial"]);
type Coverage=z.infer<typeof coverageSchema>;
interface Interval {mission:string; revision:number; start_ms:number; end_ms:number; coverage:Coverage}

export class LocalAttention {
  constructor(private db:Database.Database,private control:Control,private list:()=>string[]){}
  muted(id:string){return !!this.db.prepare("SELECT 1 FROM muted_advice WHERE id=?").get(id);}
  mute(id:string,validate:()=>void){
    this.db.transaction(()=>{
      validate();
      this.db.prepare("INSERT INTO muted_advice VALUES (?)").run(id);
    }).immediate();
  }

  async record(id:string,cohort:Cohort,start:number,end:number,coverage:Coverage,approve:Review){
    cohortSchema.parse(cohort);
    coverageSchema.parse(coverage);
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>Date.now())
      throw Error("INVALID_INTERVAL");
    const revision=this.control.status(id).revision??0;
    await approve("record",{id,revision,cohort,start,end,coverage,
      source:cohort==="demo"?"synthetic":"active human self-report, excluding idle time",
      retention:"Stored locally until erased"});
    this.db.transaction(()=>{
      if((this.control.status(id).revision??0)!==revision) throw Error("STALE_APPROVAL");
      this.db.prepare("INSERT INTO active_intervals VALUES (?,?,?,?,?,?)").run(id,revision,cohort,start,end,coverage);
    }).immediate();
  }

  private intervals(cohort:Cohort){
    const {owner,project}=this.control.knowledge.missions.scope;
    return this.db.prepare(`SELECT a.* FROM active_intervals a JOIN missions m ON m.id=a.mission
      WHERE m.owner=? AND m.project=? AND a.cohort=? ORDER BY start_ms,a.rowid`)
      .all(owner,project,cohortSchema.parse(cohort)) as Interval[];
  }

  async erase(cohort:Cohort,approve:Review){
    const intervals=this.intervals(cohort);
    await approve("erase",{cohort,intervals});
    this.db.transaction(()=>{
      if(JSON.stringify(intervals)!==JSON.stringify(this.intervals(cohort))) throw Error("STALE_APPROVAL");
      const remove=this.db.prepare("DELETE FROM active_intervals WHERE cohort=? AND mission=?");
      for(const id of this.list()) remove.run(cohort,id);
    }).immediate();
  }

  report(cohort:Cohort,ids:string[]){
    return this.control.knowledge.missions.store.snapshot(()=>{
      if(!ids.length||new Set(ids).size!==ids.length) throw Error("INVALID_COHORT");
      const selected=new Set(ids);
      const samples=this.intervals(cohort).filter(i=>selected.has(i.mission));
      const outcomes=ids.map(id=>{
        const {revision,state}=this.control.status(id);
        const rows=samples.filter(i=>i.mission===id);
        const covered=rows.length>0 && rows.every(i=>i.coverage==="complete"&&i.revision===(revision??0));
        return {id,revision,state,covered};
      });
      const missing=outcomes.filter(o=>!o.covered).map(o=>o.id);
      let cursor=0,activeMs=0,overlapMs=0;
      for(const {start_ms:start,end_ms:end} of samples){
        const added=Math.max(0,end-Math.max(cursor,start));
        activeMs+=added;
        overlapMs+=end-start-added;
        cursor=Math.max(cursor,end);
      }
      const verified=outcomes.filter(o=>o.state==="verified").length;
      return {cohort,source:cohort==="demo"?"synthetic":"self-report",outcomes,missing,verified,
        intervals:samples.length,activeMs,overlapMs,ambiguous:overlapMs>0,
        msPerVerified:missing.length||!verified||cohort==="demo"?null:activeMs/verified};
    });
  }
}
