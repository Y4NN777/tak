import {realpathSync} from "node:fs";
import {z} from "zod";
import type {SqliteRequests,Review} from "../adapters/storage/requests.js";
import {line} from "./memory.js";

export async function requestCommand(requests:SqliteRequests,args:string[],approve:Review,
  input=()=>line("Enter a JSON array of consecutive exact prompt excerpts: ")){
  const [op,id,target,destination]=args;
  if(args.length===1){
    if(op==="list") return requests.list();
    if(op==="incoming") return requests.incoming();
  }
  if(id && args.length===2){
    if(op==="show") return requests.show(id);
    if(op==="track") return requests.track(id,[],approve);
    if(op==="unlink") return requests.link(id,null,approve);
    if(op==="withdraw") return requests.withdraw(id,approve);
    if(op==="unoffer") return requests.offer(id,null,approve);
  }
  if(id && target && args.length===3){
    if(op==="track" && target==="--split"){
      const raw=await input();
      let parts:string[];
      try{parts=z.array(z.string()).min(1).max(32).parse(JSON.parse(raw));}
      catch{throw Error("INVALID_SPLIT");}
      return requests.track(id,parts,approve);
    }
    if(op==="link") return requests.link(id,target,approve);
    if(op==="offer") return requests.offer(id,target,approve);
  }
  if(op==="mark" && id && target && destination && (args.length===4 || args.length===5))
    return requests.mark(id,target,destination,args[4]??null,approve);
  if(op==="handoff" && id && target && destination && args.length===4)
    return requests.handoff(id,realpathSync(target),destination,approve);
  throw Error("INVALID_REQUEST_COMMAND");
}
