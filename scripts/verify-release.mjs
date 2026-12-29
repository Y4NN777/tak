// Verify only trusted, locally built packages. Checksums identify bytes, not publishers.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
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
  const run=(cmd,args,input="")=>execFileSync(cmd,args,{cwd,input,encoding:"utf8",timeout:60000,
    env:{...process.env,TAK_HOME:home,TAK_CLAUDE_BIN:join(cwd,"absent"),TAK_CODEX_BIN:join(cwd,"absent")}});
  const project=join(cwd,"package.json");
  writeFileSync(project,JSON.stringify({private:true,allowScripts:{"better-sqlite3@13.2.0":true}}));
  run("npm",["install","--prefix",cwd,"--prefer-offline","--no-audit","--no-fund",...archives]);
  const tk=join(cwd,"node_modules/.bin/tk");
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
  const schema=db.prepare("SELECT MAX(version) FROM schema_migrations").pluck().get();
  db.close();
  assert.equal(schema,packages[0].schema);
  for(const host of hosts){
    const js=`import {settings} from "${core}-${host}"; await settings();`;
    const config=JSON.parse(run(process.execPath,["--input-type=module","-e",js]));
    assert.deepEqual(config,JSON.parse(run(tk,["hooks",host])));
    assert(config.hooks.SessionStart[0].hooks[0].command.endsWith("hook "+host));
  }
  console.log(JSON.stringify({revision,schema,hosts}));
} finally {rmSync(cwd,{recursive:true,force:true});}
