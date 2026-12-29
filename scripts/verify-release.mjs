// Verify only trusted, locally built packages. Checksums identify bytes, not publishers.
import {reviewSession} from "./review-session.mjs";
import {reviewRuntime} from "./artifacts.mjs";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync,renameSync,symlinkSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {createRequire} from "node:module";

const dir=resolve(process.argv[2]);
const {revision,packages}=JSON.parse(readFileSync(join(dir,"release.json")));
assert.match(revision,/^[a-f0-9]{40}$/);
const core="@they4nn777/tak";
const hosts=["claude","codex"];
assert.deepEqual(packages.map(p=>p.name),[core,...hosts.map(h=>core+"-"+h)]);
const archives=packages.map(({revision:sha,file,sha256})=>{
  assert.equal(sha,revision);
  assert.match(file,/^[a-z0-9.-]+\.tgz$/);
  const path=join(dir,file);
  assert.equal(createHash("sha256").update(readFileSync(path)).digest("hex"),sha256);
  return path;
});

// A native SQLite binding needs an executable filesystem even with TMPDIR on tmpfs.
const cwd=mkdtempSync("/tmp/tak install ");
try {
  const home=join(cwd,"state");
  // Separate the harness tools from the user's PATH and npm configuration.
  const profile=join(cwd,"clean profile");
  const bin=join(profile,"bin");
  mkdirSync(bin,{recursive:true});
  symlinkSync(process.execPath,join(bin,"node"));
  const locate=name=>execFileSync("/bin/sh",["-c",'command -v "$1"',"lookup",name],{encoding:"utf8"}).trim();
  const clean={HOME:profile,PATH:bin,TAK_HOME:home,SHELL:"/bin/sh"};
  const run=(cmd,args,input="")=>execFileSync(cmd,args,{cwd,input,encoding:"utf8",timeout:60000,env:clean});
  const project=join(cwd,"package.json");
  writeFileSync(project,JSON.stringify({private:true}));
  run(locate("npm"),["install","--prefix",cwd,"--ignore-scripts","--no-audit","--no-fund",...archives]);
  const reviewed=reviewRuntime(JSON.parse(readFileSync(join(cwd,"package-lock.json"))),
    packages.map(p=>"node_modules/"+p.name));
  assert.equal(readFileSync(join(cwd,"node_modules",core,"THIRD_PARTY.txt"),"utf8"),reviewed);
  const tk=join(bin,"tk");
  symlinkSync(join(cwd,"node_modules/.bin/tk"),tk);
  assert.equal(run("/bin/sh",["-c","for tool in git make cc g++ python3 tsc; do command -v $tool && exit 1; done; exit 0"]),"");
  const installed=createRequire(project);
  for(const {name,file,sha256,...compat} of packages){
    const manifest=JSON.parse(readFileSync(join(cwd,"node_modules",name,"package.json")));
    assert.equal(manifest.version,packages[0].core);
    assert.deepEqual(manifest.tak,compat);
  }
  assert.equal(JSON.parse(run(tk,["doctor"])).storage,"ready");
  const {id}=JSON.parse(run(tk,["mission","create"],"Local qualification"));
  assert.equal(JSON.parse(run(tk,["mission","status",id])).id,id);
  const db=new (installed("better-sqlite3"))(join(home,"tak.sqlite"),{readonly:true});
  const sqlite=db.prepare("SELECT sqlite_version()").pluck().get();
  const binding=Object.keys(installed.cache).find(path=>path.endsWith(".node") && path.includes("better-sqlite3/"));
  assert(binding?.startsWith(join(cwd,"node_modules/better-sqlite3/prebuilds/")),"Expected installed SQLite prebuild");
  const runtime={platform:process.platform,arch:process.arch,node:process.version,sqlite,
    binding:binding.split("/").at(-1),cleanProfile:true};
  const schema=db.prepare("SELECT MAX(version) FROM schema_migrations").pluck().get();
  db.close();
  assert.equal(schema,packages[0].schema);
  for(const host of hosts){
    const js=`import {settings} from "${core}-${host}"; await settings();`;
    const config=JSON.parse(run(process.execPath,["--input-type=module","-e",js]));
    assert.deepEqual(config,JSON.parse(run(tk,["hooks",host])));
    assert(config.hooks.SessionStart[0].hooks[0].command.endsWith("hook "+host));
  }
  const firstUse=[];
  // Use a real terminal with inert executable stand-ins. No model or user profile.
  const env={...clean,TAK_CLAUDE_BIN:process.execPath,TAK_CODEX_BIN:process.execPath};
  const terminal=locate("script");
  const init=(host,answer)=>execFileSync(terminal,["-qec","tk init "+host+" --apply","/dev/null"],
    {cwd,env,timeout:15000,input:answer+"\n",encoding:"utf8"});
  for(const host of hosts) {
    const target=join(cwd,host==="claude"?".claude/settings.local.json":".codex/hooks.json");
    assert(!existsSync(target));
    assert.match(init(host,"no"),/"state": "declined"/);
    assert(!existsSync(target));
    assert.match(init(host,"install"),/"state": "installed"/);
    const before=readFileSync(target,"utf8");
    assert.deepEqual(JSON.parse(before),JSON.parse(run(tk,["hooks",host])));
    assert.match(init(host,"no"),/"state": "current"/);
    assert.equal(readFileSync(target,"utf8"),before);
    firstUse.push(host);
  }
  // Hide the native module only inside the disposable installation. Re-run in
  // fresh processes so the verifier's own module cache cannot hide a failure.
  const store=join(home,"tak.sqlite");
  const before=readFileSync(store);
  renameSync(binding,binding+".disabled");
  try {
    for (const args of [["doctor"],["init","manual"]]) {
      const result=spawnSync(tk,args,{cwd,env:clean,encoding:"utf8",timeout:15000});
      assert.equal(result.status,1);
      const report=JSON.parse(result.stdout);
      assert.equal(report.storage,"unavailable");
      if(args[0]==="init") assert.equal(report.state,"blocked");
    }
    assert.deepEqual(readFileSync(store),before);
  } finally {
    renameSync(binding+".disabled",binding);
  }
  assert.equal(JSON.parse(run(tk,["mission","status",id])).id,id);
  runtime.missingBindingBlocked=true;
  const reviewedHooks=hosts.map(host=>reviewSession({host,tk,cwd,clean,terminal,run}));
  console.log(JSON.stringify({revision,schema,hosts,firstUse,runtime,reviewedHooks}));
} finally {rmSync(cwd,{recursive:true,force:true});}
