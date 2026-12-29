// Synthetic records only. Exercise real generated commands in the isolated
// installation used by verify-release. Never invoke a model or read a profile.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {randomUUID} from "node:crypto";

export function reviewSession({host,tk,cwd,clean,terminal,run}) {
  const out=join(cwd,"market "+host);
  execFileSync(process.execPath,["scripts/plugin.mjs",host,out],{timeout:10000});
  const {hooks}=JSON.parse(readFileSync(join(out,"plugins/tak/hooks/hooks.json")));
  const session=randomUUID();
  const secret=randomUUID();
  const text=randomUUID();
  const mission=(...args)=>JSON.parse(run(tk,["mission",...args]));
  const {id}=JSON.parse(run(tk,["mission","create"],"Synthetic release check"));
  const write=(op,head,body)=>JSON.parse(run(tk,["mission",op,id,String(head)],JSON.stringify(body)));
  const status=()=>mission("status",id);
  const review=(op,...args)=>{
    const command=["tk","mission",op,id,...args].join(" ");
    assert.match(command,/^[a-z0-9 -]+$/);
    execFileSync(terminal,["-qefc",command,"/dev/null"],{
      cwd,env:clean,input:op+"\n",timeout:10000,stdio:"pipe",
    });
  };
  const send=kind=>{
    const input=JSON.stringify({cwd,session_id:session,hook_event_name:kind,prompt:text});
    const command=hooks[kind][0].hooks[0].command;
    const payload=execFileSync("/bin/sh",["-c",command],{
      cwd,env:{...clean,TAK_CLI:tk},input,encoding:"utf8",timeout:5000,
    });
    assert(!payload.includes(secret) && !payload.includes(text));
    return JSON.parse(payload);
  };
  const goal={result:"Keep signature",constraints:["Local only"],criteria:[{condition:"Review",method:"human"}]};
  const draft=write("propose",1,goal);
  review("confirm",draft.head);
  const source=write("capture",status().head,{origin:"prompt",content:secret,restricted:true});
  assert(!JSON.stringify(mission("inspect",id)).includes(secret));
  assert.deepEqual(send("SessionStart"),{});
  assert.deepEqual(send("UserPromptSubmit"),{});
  assert.throws(()=>run(tk,["mission","attach",id,host,session],"attach\n"),/INTERACTIVE_APPROVAL_REQUIRED/);
  assert.deepEqual(send("UserPromptSubmit"),{});
  review("attach",host,session);
  const context=JSON.parse(send("UserPromptSubmit").hookSpecificOutput.additionalContext);
  assert.equal(context.goal.result,goal.result);
  assert.equal(context.id,id);
  assert.deepEqual(send("Stop"),{});
  for(const action of ["pause","disable"]) {
    review(action,status().head);
    const current=status();
    assert.equal(current.state,action==="pause"?"paused":"disabled");
    assert.equal(current.automaticDispatch,false);
    assert.equal(current.next,null);
    assert.deepEqual(send("UserPromptSubmit"),{});
    if(action==="pause"){
      review("resume",current.head);
      review("attach",host,session);
      assert.equal(JSON.parse(send("UserPromptSubmit").hookSpecificOutput.additionalContext).id,id);
      send("Stop");
    }
  }
  assert.equal(mission("observations",id).length,4);
  review("forget",status().head,source.source);
  const bytes=readFileSync(join(clean.TAK_HOME,"tak.sqlite"));
  assert(!bytes.includes(secret) && !bytes.includes(text));
  assert.deepEqual(send("SessionEnd"),{});
  return host;
}
