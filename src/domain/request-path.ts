import {z} from "zod";

export const changeKind=z.enum(["side","steer","queue","interrupt","compact","resume","fork","answer","cancel","replace"]);
export interface Change {
  id:string;
  kind:z.infer<typeof changeKind>;
  path:string;
  ref:string|null;
}
type Phase="working"|"queued"|"interrupted"|"answered"|"cancelled"|"superseded";
export interface PathState {
  path:string;
  ancestors:string[];
  phase:Phase;
  terminal:boolean;
}

export function initial(path:string):PathState{
  return {path,ancestors:[],phase:"working",terminal:false};
}

// Every transition names the path seen by its author. Only a fork can select a new one.
export function advance(state:PathState,event:Change):PathState{
  if(state.path!==event.path) throw Error("STALE_PATH");
  if(state.terminal) throw Error("REQUEST_CLOSED");
  const {kind,ref}=event;
  const requires=["side","steer","replace","fork","resume"].includes(kind);
  if(requires!==!!ref) throw Error("INVALID_REFERENCE");
  switch(kind){
    case "fork":{
      const lineage=[...state.ancestors,state.path];
      const parent=lineage.indexOf(ref!);
      if(parent<0 || lineage.includes(event.id)) throw Error("INVALID_PARENT");
      return {path:event.id,ancestors:lineage.slice(0,parent+1),phase:"interrupted",terminal:false};
    }
    case "interrupt":case "compact":return {...state,phase:"interrupted"};
    case "side":case "steer":return state;
    case "queue":
      if(state.phase==="interrupted") throw Error("RESUME_REQUIRED");
      return {...state,phase:"queued"};
    case "resume":
      if(state.phase==="working") throw Error("NOT_SUSPENDED");
      return {...state,phase:"working"};
    case "answer":case "replace":case "cancel":
      return {...state,phase:kind==="answer"?"answered":kind==="cancel"?"cancelled":"superseded",terminal:true};
  }
}
