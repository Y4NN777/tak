// Assemble a portable evaluation kit from a clean, trusted checkout.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {inspect} from "./artifacts.mjs";

if(process.argv.length!==3) throw Error("Provide a new .zip output path");
const destination=resolve(process.argv[2]);
if(!destination.endsWith(".zip")) throw Error("Use a .zip output path");
const run=(file,args,cwd=process.cwd())=>execFileSync(file,args,{cwd,timeout:90000,maxBuffer:16000000});
run("git",["diff","--quiet","HEAD","--","scripts","docs/GETTING_STARTED.md","docs/FEEDBACK.md","package.json","package-lock.json","LICENSE","NOTICE"]);
const work=mkdtempSync(join(tmpdir(),"tak kit "));
try {
  const dir=join(work,"tak");
  mkdirSync(dir);
  run("npm",["run","build:artifacts","--",join(dir,"core")]);
  for(const host of ["claude","codex"]) run(process.execPath,["scripts/plugin.mjs",host,join(dir,host)]);
  run(process.execPath,["scripts/plugin.mjs","directory",join(dir,"tak-directory.zip")]);
  for(const [source,path] of [["GETTING_STARTED.md","START_HERE.md"],["FEEDBACK.md","FEEDBACK.md"]]) {
    const text=run("git",["show","HEAD:docs/"+source]).toString();
    inspect(path,text);
    writeFileSync(join(dir,path),text);
  }
  const paths=readdirSync(dir,{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile())
    .map(entry=>join(entry.parentPath,entry.name).slice(dir.length+1)).sort();
  const hashes=paths.map(path=>createHash("sha256").update(readFileSync(join(dir,path))).digest("hex")+"  "+path);
  writeFileSync(join(dir,"SHA256SUMS"),hashes.join("\n")+"\n");
  const files=[...paths,"SHA256SUMS"].map(path=>"tak/"+path);
  const archive=execFileSync("zip",["-X","-q","-",...files],{cwd:work,env:{PATH:process.env.PATH},timeout:30000,maxBuffer:16000000});
  writeFileSync(destination,archive,{flag:"wx"});
} finally {rmSync(work,{recursive:true,force:true});}
