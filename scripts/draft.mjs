// Local GitHub Release preview. No network, credentials or publication mode.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync,lstatSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {version} from "./artifacts.mjs";
import {required,review} from "./gate.mjs";

const [action,dir,input,...extra]=process.argv.slice(2);
assert.equal(extra.length,action==="prepare" ? 1 : 0);
const path=name=>join(dir,name);
const read=name=>{
  assert(lstatSync(path(name)).isFile(),"Regular files only");
  return readFileSync(path(name));
};
const write=(name,value)=>writeFileSync(path(name),value,{flag:"wx",mode:0o600});
const json=value=>JSON.stringify(value,null,2)+"\n";
const sha=data=>createHash("sha256").update(data).digest("hex");
const identity=()=>sha(read("SHA256SUMS"));
const sums=(kit=sha(read("tak.zip")))=>sha(read("draft.json"))+"  draft.json\n"+kit+"  tak.zip\n";
assert(!existsSync(path("WITHDRAWN")),"Candidate withdrawn");
if(action==="prepare"){
  assert.match(input,/^[a-f0-9]{40}$/);
  assert.equal(sha(read("tak.zip")),extra[0],"Kit changed during inspection");
  const body=readFileSync(new URL("../CHANGELOG.md",import.meta.url),"utf8");
  assert(body.includes("## "+version+"\n"));
  write("draft.json",json({tag_name:"v"+version,target_commitish:input,name:"Tak "+version,
    draft:true,prerelease:true,body}));
  write("SHA256SUMS",sums(extra[0]));
  const candidate=identity();
  write("checks.json",json(required().map(check=>({candidate,check,status:"unknown",evidence:""}))));
  console.log(candidate);
}else{
  assert.equal(input,identity(),"Expected original candidate digest");
  if(action==="withdraw"){
    write("WITHDRAWN",input+"\n");
  }else{
    assert.equal(action,"review");
    assert.equal(read("SHA256SUMS").toString(),sums(),"Candidate changed");
    console.log(review(input,JSON.parse(read("checks.json"))));
  }
}
