import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
const [root,child] = process.argv.slice(2);
const load = p=>import(pathToFileURL(resolve(root,"dist/src",p+".js")));
const {openLocal}=await load("cli/local");
const {compose}=await load("application/context");
const now=()=>performance.now();
const start={session:"profile",turn:null,kind:"SessionStart"};
const yes=async()=>{};
async function sample(dir,mode,warm){
  const began=now();
  const db=warm??openLocal(dir,dir);
  let id=db.list()[0];
  if(!id){
    const m=db.missions;
    const d=m.propose(m.prepare("profile"),{result:"Qualify local package",constraints:["Preserve API"],criteria:Array.from({length:8},(_,i)=>({condition:"contract "+i,method:"human",evidenceScope:"files:absent"}))});
    m.confirm(d,d.digest);
    id=d.id;
    db.interactive.handle("codex",start);
    await db.interactive.attach(id,"codex",start.session,yes);
  }
  const opened=now();
  db.verification.inspect(id);
  const checked=now();
  const snapshot=compose(db.knowledge,id);
  const selected=now();
  JSON.stringify(snapshot.context);
  const rendered=now();
  const prompt={...start,kind:"UserPromptSubmit",turn:mode};
  const payload=db.interactive.handle("codex",prompt).hookSpecificOutput.additionalContext;
  db.interactive.handle("codex",{...prompt,kind:"Stop"});
  const delivered=now();
  if(mode!=="reopen")db.close();
  console.log(JSON.stringify({mode,startup:warm?0:began,storage:opened-began,evidence:checked-opened,
    compose:selected-checked,render:rendered-selected,delivery:delivered-rendered,cleanup:now()-delivered,bytes:Buffer.byteLength(payload)}));
  if(mode==="reopen")await sample(dir,"warm",db);
}
if(child)await sample(child,"reopen");
else {
  const dir=mkdtempSync(join(tmpdir(),"profile-"));
  try {
    await sample(dir,"cold");
    execFileSync(process.execPath,[process.argv[1],root,dir],{stdio:"inherit",timeout:30000});
  } finally {rmSync(dir,{recursive:true,force:true})}
}
