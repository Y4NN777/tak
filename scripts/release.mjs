// Local Linux build. Only committed inputs enter the disposable compiler tree.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {dirname, join, relative, resolve} from "node:path";
import {tmpdir} from "node:os";
import {reviewRuntime, inspect, inventory, packages, runtimeFiles} from "./artifacts.mjs";

const run=(cmd,args,cwd=process.cwd())=>execFileSync(cmd,args,{cwd,timeout:60000,maxBuffer:16000000});
const git=(...args)=>run("git",args).toString().trimEnd();
const revision=git("rev-parse","HEAD");
const json=value=>JSON.stringify(value,null,2)+"\n";
const fixtures=["auth.ts","boundary.test.ts.in","contract.test.ts.in","goal.json"].map(p=>"fixtures/expiry/"+p);
const shared=["LICENSE","NOTICE"];
const inputs=["docs/GETTING_STARTED.md",...shared,...fixtures,"tsconfig.json","package.json","package-lock.json"];

function snapshot(dir) {
  const sources=[], migrations=[];
  for (const row of git("ls-tree","-rz",revision,"--","src","migrations",...inputs).split("\0").filter(Boolean)) {
    const [meta,path]=row.split("\t");
    const [mode,type,oid]=meta.split(" ");
    if (/^src\/[a-zA-Z0-9_/-]+\.ts$/.test(path)) sources.push(path);
    else if (/^migrations\/\d+_[a-z0-9_]+\.sql$/.test(path)) migrations.push(path.slice(11));
    else if (!inputs.includes(path)) {
      assert(!path.endsWith(".ts") && !path.endsWith(".sql"),"Unexpected source name");
      continue;
    }
    assert(type==="blob" && /^100(644|755)$/.test(mode),"Expected a regular file");
    mkdirSync(dirname(join(dir,path)),{recursive:true});
    writeFileSync(join(dir,path),run("git",["cat-file","blob",oid]));
  }
  const root=JSON.parse(readFileSync(join(dir,"package.json")));
  const manifests=packages(root,revision,migrations);
  symlinkSync(resolve("node_modules"),join(dir,"node_modules"));
  // Follow static and dynamic imports from the CLI instead of shipping all of src.
  writeFileSync(join(dir,"release.json"),json({extends:"./tsconfig.json",include:["src/main.ts"]}));
  const emitted=run(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"-p",join(dir,"release.json"),
    "--sourceMap","false","--listEmittedFiles"],dir).toString().trimEnd().split("\n")
    .map(line=>relative(dir,line.replace(/^TSFILE: /,"")));
  return {manifests,runtime:[...runtimeFiles(sources,emitted),
    ...migrations.map(p=>"migrations/"+p),...fixtures]};
}

function adapter(host) {
  return `import {readFileSync} from "node:fs";
const read=url=>JSON.parse(readFileSync(url,"utf8")).tak;
const expected=read(new URL("./package.json",import.meta.url));
const actual=read(new URL(import.meta.resolve("@they4nn777/tak/package.json")));
if (!["revision","schema","core"].every(k=>expected[k]===actual[k])) throw Error("INCOMPATIBLE_CORE");
const {runCli}=await import("@they4nn777/tak/dist/src/main.js");
export function settings() { return runCli(["hooks","${host}"]); }
`;
}

function pack(work,out,manifest,runtime) {
  const {host}=manifest.tak;
  const stage=join(work,host??"core");
  mkdirSync(stage);
  const files=new Map([["package.json",json(manifest)],["README.md",
    host ? "# Tak — Your intent. Unbroken.\n\nLocal "+host+" adapter. Call settings() to print hook settings. See the matching core README for setup, privacy and support.\n"
      : readFileSync(join(work,"docs/GETTING_STARTED.md"),"utf8")]]);
  if(host) files.set("adapter.js",adapter(host));
  else files.set("THIRD_PARTY.txt",reviewRuntime(JSON.parse(readFileSync(join(work,"package-lock.json")))));
  for(const path of [...shared,...host?[]:runtime]) files.set(path,readFileSync(join(work,path),"utf8"));
  for(const [path,text] of files) {
    inspect(path,text);
    mkdirSync(dirname(join(stage,path)),{recursive:true});
    writeFileSync(join(stage,path),text);
  }
  const file=run("npm",["pack","--ignore-scripts","--silent","--pack-destination",out],stage).toString().trim();
  assert.match(file,/^[a-z0-9.-]+\.tgz$/);
  const tar=join(out,file);
  const members=run("tar",["-tzf",tar]).toString().trimEnd().split("\n");
  inventory([...files.keys()].map(p=>"package/"+p),members);
  const bytes=run("tar",["-xOzf",tar]);
  assert(bytes.equals(Buffer.from(members.map(p=>files.get(p.slice(8))).join(""))),"Packed bytes changed");
  return {name:manifest.name,...manifest.tak,file,sha256:createHash("sha256").update(readFileSync(tar)).digest("hex")};
}

assert(process.argv.length===3,"Provide a new output directory");
const destination=resolve(process.argv[2]);
const work=mkdtempSync(join(tmpdir(),"tak-build-"));
try {
  const {manifests,runtime}=snapshot(work);
  const out=join(work,"archives");
  mkdirSync(out);
  const entries=manifests.map(m=>pack(work,out,m,runtime));
  mkdirSync(destination);
  for(const {file} of entries) copyFileSync(join(out,file),join(destination,file));
  writeFileSync(join(destination,"release.json"),json({revision,packages:entries}));
} finally {rmSync(work,{recursive:true,force:true});}
