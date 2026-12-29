import {linkSync,lstatSync,mkdirSync,readFileSync,realpathSync,renameSync,unlinkSync,writeFileSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {planHooks} from "../hosts/hooks.js";
import type {Agent} from "../ports/native.js";

function read(dir:string,path:string) {
  const parent=lstatSync(dir,{throwIfNoEntry:false});
  if(!parent) return undefined;
  if(!parent.isDirectory() || parent.uid!==process.getuid?.()) throw Error("UNSAFE_HOOK_DIRECTORY");
  const stat=lstatSync(path,{throwIfNoEntry:false});
  if(!stat) return undefined;
  if(!stat.isFile() || stat.nlink!==1 || stat.uid!==process.getuid?.() || stat.size>262144)
    throw Error("UNSAFE_HOOK_FILE");
  const bytes=readFileSync(path);
  if(!Buffer.from(bytes.toString()).equals(bytes)) throw Error("INVALID_HOOK_SETTINGS");
  return bytes.toString();
}

type Approve=(action:string,details:unknown)=>Promise<void>;
export async function configure(root:string,agent:Agent,cli:string,approve?:Approve) {
  if(realpathSync(root)===realpathSync(homedir())) throw Error("PROJECT_DIRECTORY_REQUIRED");
  const dir=join(root,"."+agent);
  const path=join(dir,agent==="claude"?"settings.local.json":"hooks.json");
  const before=read(dir,path);
  const {add,present,text}=planHooks(agent,process.execPath,cli,before??"{}");
  const preview={agent,path,add,present,
    trust:"Run these commands on project events. Confirm trust separately in the host. Attach a mission separately to share context."};
  if(!add.length || !approve) return {...preview,state:add.length?"preview":"current"};
  if(Buffer.byteLength(text)>262144) throw Error("HOOK_SETTINGS_LIMIT");
  await approve("install",preview);
  if(read(dir,path)!==before) throw Error("STALE_APPROVAL");
  if(!lstatSync(dir,{throwIfNoEntry:false})) mkdirSync(dir,{mode:0o700});
  const temp=join(dir,".tak-"+randomUUID());
  writeFileSync(temp,text,{flag:"wx",mode:0o600});
  try {
    if(read(dir,path)!==before) throw Error("STALE_APPROVAL");
    if(before===undefined) linkSync(temp,path);
    else renameSync(temp,path);
  } finally {
    if(lstatSync(temp,{throwIfNoEntry:false})) unlinkSync(temp);
  }
  return {...preview,state:"installed"};
}
