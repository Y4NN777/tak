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
