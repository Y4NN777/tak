import type {openLocal} from "./local.js";
import {line} from "./memory.js";
import {choice} from "../application/drafts.js";
import {infer} from "../application/isolated.js";
import {isolatedHost} from "../hosts/native.js";
import type {Review} from "../adapters/storage/requests.js";

export async function promptCommand(local:ReturnType<typeof openLocal>,args:string[],approve:Review,input=line){
  const [op,id,option]=args;
  const {alignmentWindow:window,drafts}=local;
  if(!id) throw Error("INVALID_INPUT");
  if(op==="draft"&&args.length<=3){
    const original=await input("Enter your local draft: ");
    const tip=drafts.suggest(id,original);
    if(!tip||!option) return {original,tip};
    const edit=option==="edit"?await input("Enter a replacement addition: "):undefined;
    return drafts.review(tip,choice.parse(option),approve,edit);
  }
  if(args.length===2){
    if(op==="history") return local.prompts.history(id);
    if(op==="prepare") return window.prepare(id);
    if(op==="status") return window.status(id);
    if(op==="withdraw") return window.withdraw(id,approve);
    if(op==="queue") return window.queue(id,approve);
    if(op==="edit"){
      const draft=window.prepare(id);
      const addition=await input("Enter an extra instruction for manual handoff: ");
      const prompt=draft.prompt+"\n"+addition;
      await approve("edit",{draft,prompt,scope:"One manual handoff only. No delivery."});
      if(window.prepare(id).cursor!==draft.cursor) throw Error("STALE_APPROVAL");
      return {prompt,route:"manual"};
    }
    if(op==="infer"){
      const local=window.prepare(id);
      const agent=local.route;
      if(agent!=="claude"&&agent!=="codex") return {local,gap:"unsupported"};
      const bin=agent==="claude"?process.env.TAK_CLAUDE_BIN:process.env.TAK_CODEX_BIN;
      return infer(window,id,isolatedHost(agent,bin??agent),approve);
    }
  }
  throw Error("INVALID_INPUT");
}
