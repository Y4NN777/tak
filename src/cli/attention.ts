import {modeSchema} from "../application/attention.js";
import {cohortSchema,coverageSchema} from "../adapters/storage/attention.js";
import type {Review} from "../adapters/storage/requests.js";
import type {openLocal} from "./local.js";

export async function attentionCommand({attention,timing}:ReturnType<typeof openLocal>,args:string[],approve:Review){
  const [op,key,group,start,end,coverage]=args;
  if(!args.length) return attention.view();
  if(args.length===1) return attention.view(modeSchema.parse(op));
  if(op==="timing"&&args.length>=3) return timing.report(cohortSchema.parse(key),args.slice(2));
  if(op==="dismiss"&&args.length===2) await attention.dismiss(key!,approve);
  else if(op==="erase"&&args.length===2) await timing.erase(cohortSchema.parse(key),approve);
  else if(op==="record"&&args.length===6&&/^\d+$/.test(start!)&&/^\d+$/.test(end!))
    await timing.record(key!,cohortSchema.parse(group),Number(start),Number(end),coverageSchema.parse(coverage),approve);
  else throw Error("INVALID_INPUT");
  return {action:op,recorded:true};
}
