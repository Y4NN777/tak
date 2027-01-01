import {fixture} from "./turn-fixture.js";
export const yes=async()=>{};
export async function scenario(agent:"codex"|"claude"="codex"){
  const f=await fixture();
  const {memory,requests:r,interactive:h}=f.local;
  const start={kind:"SessionStart" as const,session:"active",turn:null};
  h.handle(agent,start);
  const g=h.list()[0]!.generation;
  await memory.start(g,"C",10,[],yes);
  await h.attach(f.id,agent,start.session,yes);
  const track=async(text:string)=>{
    await memory.add(g,"prompt",async()=>text);
    return (await r.track(memory.read(g).events.at(-1)!.id,[],yes))[0]!;
  };
  const id=await track("Fix parser and test");
  await r.link(id,f.id,yes);
  const steer=async(text:string)=>r.mark(id,id,"steer",await track(text),yes);
  const submit=(turn:string)=>h.handle(agent,{...start,kind:"UserPromptSubmit",turn});
  submit("one");
  await steer("Include unicode");
  h.handle(agent,{...start,compact:true});
  return {...f,g,idRequest:id,start,steer,submit,r,h,track};
}
