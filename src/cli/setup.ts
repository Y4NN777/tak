import {configure} from "./configure.js";
import type {Agent} from "../ports/native.js";
import {accessSync,constants,realpathSync,statSync} from "node:fs";
import {delimiter,resolve} from "node:path";

function executable(name:string,path:string) {
  const candidates=name.includes("/") ? [name] : path.split(delimiter).map(dir=>resolve(dir,name));
  for(const file of candidates) {
    try {
      if(!statSync(file).isFile()) continue;
      accessSync(file,constants.X_OK);
      return realpathSync(file);
    } catch { /* Continue to the next PATH entry. */ }
  }
  return undefined;
}

export async function diagnostics(cli:string,env:NodeJS.ProcessEnv=process.env) {
  const path=env.PATH??"";
  const tk=executable("tk",path);
  const [major=0,minor=0]=process.versions.node.split(".").map(Number);
  const nodeSupported=major > 22 || major===22 && minor >= 20;
  let storage="unavailable";
  try {
    const {openLocal}=await import("./local.js");
    const local=openLocal(env.TAK_HOME);
    try { local.list(); storage="ready"; } finally { local.close(); }
  } catch { /* Keep paths and native binding errors private. */ }
  return {
    node:process.version,nodeSupported,storage,
    command:!tk?"off-path":tk===realpathSync(cli)?"current":"collision",
    hosts:{
      claude:!!executable(env.TAK_CLAUDE_BIN??"claude",path),
      codex:!!executable(env.TAK_CODEX_BIN??"codex",path),
    },
    manual:"Use this CLI by absolute path. Run tk mission create, then tk mission restart ID new after confirmation.",
    guidance:!nodeSupported?"Use Node.js 22.20 or newer.":storage!=="ready"?
      "Check TAK_HOME ownership, private permissions, SQLite binding and migrations.":
      "Use tk hosts to inspect capabilities. Discovery only checks executable files.",
  };
}

export async function initialize(args:string[],cli:string,root:string,env:NodeJS.ProcessEnv,
  approve:(action:string,details:unknown)=>Promise<void>) {
  const [target,option]=args;
  if(args.length>2 || (target!==undefined && target!=="claude" && target!=="codex" && target!=="manual")
      || (option!==undefined && (option!=="--apply" || target==="manual")))
    throw Error("Usage: tk init [manual|claude|codex] [--apply]");
  const report=await diagnostics(cli,env);
  const inspect=async(agent:Agent,apply=false)=>{
    try {
      const project=realpathSync(root);
      const global=agent==="claude"?env.CLAUDE_CONFIG_DIR:env.CODEX_HOME;
      if(global) {
        const target=resolve(project,"."+agent);
        let resolved=resolve(global);
        try {resolved=realpathSync(global);}
        catch(error) {
          if((error as NodeJS.ErrnoException).code!=="ENOENT") throw error;
        }
        if(target===resolved || target===resolve(global)) throw Error("PROJECT_DIRECTORY_REQUIRED");
      }
      return await configure(project,agent,cli,apply?approve:undefined);
    }
    catch(error) {
      const code=error instanceof Error?error.message:"";
      if(code==="NOT_APPROVED") return {state:"declined"};
      const safe=/^(UNSAFE_HOOK_(DIRECTORY|FILE)|INVALID_HOOK_SETTINGS|CONFLICTING_TAK_HOOK|STALE_APPROVAL|INTERACTIVE_APPROVAL_REQUIRED|PROJECT_DIRECTORY_REQUIRED|HOOK_SETTINGS_LIMIT)$/;
      return {state:"blocked",reason:safe.test(code)?code:"SETTINGS_UNAVAILABLE"};
    }
  };
  if(!report.nodeSupported || report.storage!=="ready") return {...report,state:"blocked",reason:"RUNTIME"};
  if(!target) return {...report,state:"ready",plans:{claude:await inspect("claude"),codex:await inspect("codex")},
    next:"Review an available host with tk init HOST. Use tk init HOST --apply in a trusted project or tk init manual."};
  if(target==="manual") return {...report,state:"manual"};
  if(option && !report.hosts[target]) return {...report,state:"blocked",reason:"HOST_NOT_FOUND"};
  const result=await inspect(target,!!option);
  return {...report,...result,next:result.state==="preview" ? "Run tk init "+target+" --apply to review and authorize." :
    result.state==="current" || result.state==="installed" ?
      "Review project trust in the host. Start a session and check tk mission sessions before attaching." : report.manual};
}
