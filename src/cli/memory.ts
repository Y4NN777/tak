import { createInterface } from "node:readline/promises";
import { z } from "zod";
import type { SqliteMemory } from "../adapters/storage/memory.js";
import { openLocal } from "./local.js";
import { approve } from "./mission.js";

export async function line(question="Enter one non-sensitive line for local use: "){
  if(!process.stdin.isTTY || !process.stderr.isTTY) throw Error("INTERACTIVE_INPUT_REQUIRED");
  const terminal=createInterface({input:process.stdin,output:process.stderr});
  try{
    const text=await terminal.question(question);
    if(!text.trim() || Buffer.byteLength(text)>8192) throw Error("INVALID_INPUT");
    return text;
  }finally{terminal.close();}
}

export async function command(m:SqliteMemory,args:string[],review:typeof approve,input=line){
  const [op,key,detail,duration,...fields]=args;
  if(op==="list" && args.length===1) return m.list();
  if(op==="restrict") return m.deny(args.slice(1),review);
  if(op==="start" && key && detail && duration && /^\d+$/.test(duration))
    return m.start(key,detail,Number(duration),fields,review);
  if(key && args.length===2){
    if(op==="show") return m.read(key);
    if(op==="search") return m.read(key,await input());
    if(op==="revoke") return m.revoke(key,review);
  }
  if(key && detail && args.length===3){
    if(op==="forget") return m.forget(key,z.uuid().parse(detail),review);
    if(op==="add") return m.add(key,z.enum(["prompt","reply","action","result"]).parse(detail),input);
  }
  throw Error("INVALID_MEMORY_COMMAND");
}

export async function memoryCommand(args:string[]){
  const local=openLocal();
  try{ return await command(local.memory,args,approve); }
  catch(e){if(e instanceof z.ZodError) throw Error("INVALID_MEMORY_INPUT"); throw e;}
  finally{local.close();}
}
