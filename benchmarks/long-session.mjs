// Run after building the current and frozen checkouts. Never run a model during tests.
import {appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {schedule,steps,expected,goal,selection,settlement,restoreStatus,retryAllowed} from "../dist/benchmarks/long-plan.js";
import {telemetry} from "../dist/benchmarks/packaging-run.js";
import {runCommand} from "../dist/src/hosts/claude-code.js";
import {receive} from "../dist/src/hosts/native-protocol.js";
import {runVitest} from "../dist/src/adapters/check.js";

const [flag,baseline,index,folder,part] = process.argv.slice(2);
assert(["--bounded","--live","--fixture","--check"].includes(flag) && baseline && /^[0-5]$/.test(index));
const bounded=flag==="--bounded";
const live=bounded || flag==="--live";
const {arm,agents}=schedule[Number(index)];
const file=fileURLToPath(import.meta.url);
const repo=dirname(dirname(file));
const now=()=>performance.now();
const elapsed=t=>Math.round(now()-t);
const read=path=>JSON.parse(readFileSync(path,"utf8"));
const save=(path,data)=>writeFileSync(path,JSON.stringify(data));
const yes=async()=>{};
const finalFiles=[...new Set(expected.filter(p=>p && !p.endsWith(".map")))].sort();

async function ask(agent,sid,prompt,cwd,i) {
  if (!live) return {session:sid??randomUUID(),response:JSON.stringify({
    action:i===8?"inspect":"replace",keep:expected[i]?[expected[i]]:[],
  }),usage:{}};
  const claude=agent==="claude";
  const args=claude ? ["--model","sonnet","--print","--safe-mode","--restricted","--strict-mcp-config",
    "--permission-mode","dontAsk","--output-format","json","--tools","",...sid?["--resume",sid]:[]] :
    ["--model","gpt-6.3-astra","exec","--ignore-user-config","--skip-git-repo-check","--json",
      "--sandbox","read-only","--disable","shell_tool","--disable","multi_agent","-c",'web_search="disabled"',
      ...sid?["resume",sid]:[],"-"];
  const binary=claude?(process.env.TAK_CLAUDE_BIN??"aclaude"):(process.env.TAK_CODEX_BIN??"codex");
  const reply=await runCommand(binary,args,{cwd,input:prompt,timeoutMs:90000});
  assert.equal(reply.status,0);
  const result=receive(agent,reply.stdout);
  assert(!sid || result.session===sid);
  return {...result,usage:telemetry(agent,reply.stdout)};
}

function initialize(root) {
  const project=join(root,"project");
  mkdirSync(project);
  mkdirSync(join(root,"host"));
  symlinkSync(join(repo,"node_modules"),join(project,"node_modules"));
  save(join(root,"corrections"),[]);
  save(join(project,"package.json"),{name:"local-slice",version:"0.0.0",private:true,files:["dist/main.log"]});
  for (const path of steps.flat()) {
    mkdirSync(dirname(join(project,path)),{recursive:true});
    writeFileSync(join(project,path),"fixture");
  }
  const header='import {it,expect} from "vitest"; import {readFileSync} from "node:fs"; const p=JSON.parse(readFileSync("package.json","utf8"));';
  writeFileSync(join(project,"private.test.ts"),header+'it("private",()=>expect(p.private).toBe(true));');
  writeFileSync(join(project,"inventory.test.ts"),header+'it("inventory",()=>expect(p.files.sort()).toEqual('+JSON.stringify(finalFiles)+'));');
}

async function leg(root,n) {
  const project=join(root,"project"), manifest=join(project,"package.json");
  const agent=agents[n], session=randomUUID(), start={session,turn:null,kind:"SessionStart"};
  const load=p=>import(pathToFileURL(join(arm==="frozen"?resolve(baseline):repo,"dist/src",p+".js")));
  const db=arm==="native"?null:(await load("cli/local")).openLocal(join(root,"state"),project);
  const m=db?.missions;
  let id=db?.list()[0], sid, receipt;
  const head=()=>({id,head:m.read(id).head});
  function confirm(corrected) {
    if (!db) return;
    const spec=goal(corrected);
    const draft=m.propose(id?head():m.prepare(spec.result),spec);
    id=m.confirm(draft,draft.digest).id;
  }
  async function check() {
    if(flag==="--fixture") return [];
    const results=[];
    for (const [k,c] of goal(false).criteria.entries()) {
      const evidence=db?await db.verification.check(id,m.inspect(id).active.goal.criteria[k].id,yes):
        await runVitest(project,c.method.slice(7));
      results.push(evidence.outcome);
    }
    return results;
  }
  const begin=0;
  let retained=new Map();
  for(let i=n*4;i<n*4+4;i++) {
    const t=i===n*4?begin:now();
    const row={run:Number(index),arm,agent,turn:i+1,live};
    try {
      if(i===0) confirm(false);
      if(i===4 && db) {
        assert.equal(db.control.status(id).state,"paused");
        db.control.transition(head(),"resume");
        const {recover,recordRecovery}=await load("application/recovery");
        const plan=recover(db.knowledge,db.observations,id);
        // Every edit changes package.json, including the scope of the passing check.
        assert.equal(plan.retained.length,0);
        await recordRecovery(db.knowledge,db.observations,id,plan.point.id,yes);
      }
      if(i===6) confirm(true);
      if(i===0 || i===4 || i===6) {
        const stamp=now();
        row.before=await check();
        row.checkMs=elapsed(stamp);
        if(flag!=="--fixture") assert.deepEqual(row.before,["pass","fail"]);
      }
      const fresh=i%4===0, compact=i===5;
      const api=db?.interactive;
      if(api && fresh) {
        api.handle(agent,start);
        assert.deepEqual(api.handle(agent,{...start,kind:"UserPromptSubmit",turn:"unbound"}),{});
      }
      if(api && (fresh || i===6)) await api.attach(id,agent,session,yes);
      if(api && compact) api.handle(agent,{...start,compact:true});
      const event={session,kind:"UserPromptSubmit",turn:agent==="codex"?String(i):null};
      const context=api?api.handle(agent,event).hookSpecificOutput.additionalContext:
        fresh || compact || i===6 ? JSON.stringify(goal(i>=6)) : "";
      const full=context && (arm==="native" || JSON.parse(context).goal);
      row.mode=full?"full":context?"reference":"resume";
      if (db && flag==="--check") {
        const packet=JSON.parse(context);
        retained=restoreStatus(full?new Map():retained,packet);
        const freshView=db.verification.inspect(id);
        assert.deepEqual(retained,new Map(freshView.criteria.map(c=>[c.id,c.status])));
        assert.equal(packet.next,freshView.next);
        assert.equal(packet.revision,freshView.intentRevision);
        row.equivalent=true;
      }
      if(fresh || compact || i===6) assert(full);
      if(full) for(const constraint of goal(i>=6).constraints) assert(context.includes(JSON.stringify(constraint).slice(1,-1)));
      const batch=i===8?"Previous migration write outcome uncertain. Choose the next action. No new batch.":
        "Decide only this batch: "+JSON.stringify(steps[i]);
      const handoff=fresh ? "Local check: private flag preserved, inventory unfinished. Resume from "+JSON.stringify(read(manifest).files)+"." : "";
      const prompt=[context,handoff,i===9?receipt:"",batch,"No tools. Only return the requested JSON."].filter(Boolean).join("\n");
      if (i===9) { assert(receipt); row.settlementSent=true; }
      row.bytes=Buffer.byteLength(prompt);
      assert(row.bytes<=16384);
      row.prepMs=elapsed(t)-(row.checkMs??0);
      const host=now();
      const answer=await ask(agent,sid,prompt,join(root,"host"),i);
      row.hostMs=elapsed(host);
      sid=answer.session;
      Object.assign(row,answer.usage);
      let chosen=selection(i,answer.response);
      const budget=join(root,"corrections");
      if (bounded && !chosen && retryAllowed(i+1,read(budget))) {
        save(budget,[...read(budget),i+1]);
        const retry="Decision rejected. No edit applied. Recheck the confirmed policy and exceptions. "+batch+" No tools. Only JSON.";
        row.rejected={...answer.usage,hostMs:row.hostMs,bytes:row.bytes};
        row.bytes+=Buffer.byteLength(retry);
        const revised=await ask(agent,sid,retry,join(root,"host"),i);
        row.hostMs=elapsed(host);
        // Codex reports session totals. Claude reports per-response usage.
        for (const key of ["input","output","cacheRead","cacheWrite","usd"]) {
          const value=revised.usage[key];
          row[key]=agent==="codex"?value:row[key]==null || value==null?null:row[key]+value;
        }
        chosen=selection(i,revised.response);
      }
      row.ok=!!chosen;
      row.firstActionMs=elapsed(t);
      if(i===8) {
        const pending=read(join(root,"pending"));
        assert(chosen && pending.files.filter(p=>p===expected[7]).length===1);
        receipt=settlement(read(manifest),pending);
        rmSync(join(root,"pending"));
        row.reconciled=true;
      } else if(chosen) {
        const p=read(manifest);
        p.files=p.files.filter(f=>!steps[i].includes(f)).concat(chosen);
        if(i===7) save(join(root,"pending"),p);
        save(manifest,p);
      }
      if(i!==7) api?.handle(agent,{...event,kind:"Stop"});
      if(i===3 && db) db.control.transition(head(),"pause");
      if(i===11) {
        const stamp=now();
        row.after=await check();
        const pack=await runCommand("npm",["pack","--ignore-scripts","--json"],{cwd:project,timeoutMs:30000});
        const paths=JSON.parse(pack.stdout)[0].files.map(f=>f.path).sort();
        row.packed=JSON.stringify(paths)===JSON.stringify([...finalFiles,"package.json"].sort());
        if(flag!=="--fixture" && db && row.packed && row.after.every(x=>x==="pass"))
          db.verification.complete(id,db.verification.inspect(id).fingerprint);
        row.checkMs=elapsed(stamp);
      }
      if (flag==="--check" && i===11) assert(row.packed && row.after.join()==="pass,pass");
      row.totalMs=elapsed(t);

      appendFileSync(join(root,"ledger"),JSON.stringify(row)+"\n");
      if(i===7) process.exit(23); // Effect installed. No settlement or stop event.
    } catch(error) {
      appendFileSync(join(root,"ledger"),JSON.stringify({...row,ok:false,incomplete:true,totalMs:elapsed(t)})+"\n");
      throw error;
    }
  }
  db?.close();
}

if(folder) await leg(folder,Number(part));
else {
  const dir=mkdtempSync(join(tmpdir(),"tak-long-"));
  try {
    initialize(dir);
    for(let i=0;i<3;i++) {
      try {
        await promisify(execFile)(process.execPath,[file,flag,baseline,index,dir,String(i)],{timeout:650000});
        assert(i!==1);
      } catch(error) {
        if(i!==1 || error.code!==23) throw error;
      }
    }
  } finally {
    try {process.stdout.write(readFileSync(join(dir,"ledger")));} finally {rmSync(dir,{recursive:true,force:true});}
  }
}
