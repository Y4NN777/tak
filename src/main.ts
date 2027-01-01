#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { readFile, stat, unlink, writeFile } from "node:fs/promises";
import { inspectClaudeCode, runClaudeLiveProbe } from "./hosts/claude-code.js";
import { listHostReports } from "./hosts/index.js";
import { closeIpcServer, startIpcServer, type IpcServerOptions } from "./ipc/server.js";

const help = `Tak · Your intent. Unbroken.

Usage:
  tk init [manual|claude|codex] [--apply]
  tk doctor
  tk hosts
  tk hooks claude|codex
  tk prompt history <generation>
  tk prompt draft <mission> [accept|decline|edit|mute]
  tk prompt prepare|edit|infer|queue|withdraw|status <request>
  tk attention [observer|companion|coach|supervised]
  tk attention dismiss <advice-id>
  tk attention record <mission> native|tak|demo <start-ms> <end-ms> complete|partial
  tk attention timing native|tak|demo <mission> [more...]
  tk attention erase native|tak|demo
  tk request list|incoming
  tk request mark <request> <current-path> <action> [reference]
  tk request track <prompt-entry> [--split]
  tk request show|unlink|unoffer|withdraw <request>
  tk request link <request> <mission>
  tk request offer <request> <reply-entry>
  tk request handoff <request> <project-path> <destination-mission>
  tk memory list
  tk memory start <generation|manual> B|C|D <minutes> [fields...]
  tk memory show|search|revoke <generation>
  tk memory add <generation> prompt|reply|action|result
  tk memory forget <generation> <entry>
  tk memory restrict [denied fields...]
  tk mission sessions
  tk mission attach|detach <id> claude|codex <session>
  tk mission observe <id> < event.json
  tk mission observations <id>
  tk mission align <id> <observation-id>
  tk mission next|continue <id> <stop-observation-id> [brief|steps]
  tk mission automatic <id> <stop-observation-id> <additional-turns> <repeat-limit> [seconds]
  tk mission assisted <id> <head>
  tk mission native <id> claude|codex [review]
  tk mission work <id> claude|codex <file.ts> [more.ts ...]
  tk mission repair <id> claude|codex <max-turns> <repeat-limit>
  tk mission react <id> < event.json
  tk mission attempts <id>
  tk mission checkpoints <id>
  tk mission recover <id> [checkpoint]
  tk mission rebuild <id> <checkpoint>
  tk mission invalidate <id> <assumption-index> <negative-evidence-id>
  tk mission restart <id> native|new
  tk mission reconcile <id> <operation> <session> finished|failed|cancelled <inspection-ref>
  tk mission evidence <id>
  tk mission check <id> <criterion-id>
  tk mission judge <id> <criterion-id> pass|fail
  tk mission complete <id> <assessment-fingerprint>
  tk mission context <id> <max-utf8-bytes>
  tk mission prepare <id> <max-utf8-bytes> < profile.json
  tk mission record|send <id> <context-id>
  tk mission create | list
  tk mission inspect <id> [subject] | status <id>
  tk mission propose|confirm|pause|resume|enable|disable|cancel <id> <head>
  tk mission link <id> <head> <session>
  tk mission capture <id> <head>
  tk mission discover|forget <id> <head> <source>
  tk mission edit|decide|revoke <id> <head> <decision>
  tk host probe claude [--live]
  tk ipc serve --socket <path> [--mission <id>]
  tk --help
`;

function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

function socketOption(args: string[]): string {
  const index = args.indexOf("--socket");
  const value = index >= 0 ? args[index + 1] : undefined;
  if (!value || index !== 0 || args.length !== 2) {
    throw new Error("Usage: tk ipc serve --socket <path> [--mission <id>]");
  }
  return value;
}

async function serve(socketPath: string, options: IpcServerOptions = {}): Promise<void> {
  const server = await startIpcServer(socketPath, listHostReports, options);
  const file = socketPath + ".grant";
  let written = false;
  try {
    if (!(await stat(socketPath)).isSocket()) throw Error("INVALID_SOCKET");
    if (options.grant) {
      await writeFile(file, options.grant.token, { flag: "wx", mode: 0o600 });
      written = true;
    }
    console.log(`Tak IPC listening at ${socketPath}`);
    await new Promise<void>(resolve => {
      const stop = () => {
        process.removeListener("SIGTERM", stop);
        process.removeListener("SIGINT", stop);
        resolve();
      };
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    });
  } finally {
    try {
      await closeIpcServer(server, socketPath);
    } finally {
      if (written) await unlink(file);
    }
  }
}

async function serveMission(socket: string, mission: string) {
  const { openLocal } = await import("./cli/local.js");
  const { approve } = await import("./cli/mission.js");
  const local = openLocal();
  try {
    const inspect = () => local.control.status(mission);
    const { id } = inspect();
    await approve("grant", { id, socket, fields: ["state", "enabled", "head"], lifetime: "this server" });
    await serve(socket, { grant: { mission, token: randomBytes(32).toString("hex"), inspect } });
  } finally {
    local.close();
  }
}

export async function runCli(args: string[]): Promise<number> {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    console.log(help);
    return 0;
  }

  switch (args[0]) {
    case "init": {
      const {initialize}=await import("./cli/setup.js");
      const report=await initialize(args.slice(1),fileURLToPath(import.meta.url),process.cwd(),process.env,
        async(action,details)=>(await import("./cli/mission.js")).approve(action,details));
      printJson(report);
      return report.state==="blocked" ? 1 : 0;
    }
    case "hooks":
    case "hook": {
      const agent = args[1];
      if (agent !== "claude" && agent !== "codex") throw Error("INVALID_AGENT");
      if (args[0] === "hook" && args.length === 3) {
        // Check the installed package before consuming a host event or opening the store.
        const path = import.meta.url.endsWith(".ts") ? "../package.json" : "../../package.json";
        const pkg = JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
        const versions = /^core=([0-9A-Za-z.-]+),([0-9A-Za-z.-]+)$/.exec(args[2]!);
        const compatible = versions && (pkg.name === "tak"
          ? pkg.version === versions[1]
          : pkg.name === "@they4nn777/tak" && pkg.version === versions[2] && pkg.tak?.core === pkg.version);
        if (!compatible) throw Error("INCOMPATIBLE_CORE");
      } else if (args.length !== 2) throw Error("INVALID_AGENT");
      if (args[0] === "hooks") {
        const { settings } = await import("./hosts/hooks.js");
        printJson(settings(agent,process.execPath,fileURLToPath(import.meta.url)));
      } else {
        const { hook } = await import("./cli/hook.js");
        printJson(await hook(agent,process.stdin));
      }
      return 0;
    }
    case "prompt": {
      const {openLocal}=await import("./cli/local.js");
      const {promptCommand}=await import("./cli/prompt.js");
      const {approve}=await import("./cli/mission.js");
      const local=openLocal();
      try{printJson(await promptCommand(local,args.slice(1),approve));}
      finally{local.close();}
      return 0;
    }
    case "attention": {
      const {openLocal}=await import("./cli/local.js");
      const {attentionCommand}=await import("./cli/attention.js");
      const {approve}=await import("./cli/mission.js");
      const local=openLocal();
      try{printJson(await attentionCommand(local,args.slice(1),approve));}
      finally{local.close();}
      return 0;
    }
    case "request": {
      const {openLocal}=await import("./cli/local.js");
      const {requestCommand}=await import("./cli/request.js");
      const {approve}=await import("./cli/mission.js");
      const local=openLocal();
      try{printJson(await requestCommand(local.requests,args.slice(1),approve));}
      finally{local.close();}
      return 0;
    }
    case "memory": {
      const {memoryCommand}=await import("./cli/memory.js");
      printJson(await memoryCommand(args.slice(1)));
      return 0;
    }
    case "mission": {
      const { missionCommand } = await import("./cli/mission.js");
      printJson(await missionCommand(args.slice(1)));
      return 0;
    }
    case "doctor": {
      if (args.length !== 1) throw Error("Usage: tk doctor");
      const { doctor } = await import("./cli/doctor.js");
      const report = await doctor();
      printJson(report);
      return report.storage === "ready" ? 0 : 1;
    }
    case "hosts":
      if (args.length !== 1) throw new Error("Usage: tk hosts");
      printJson(await listHostReports());
      return 0;
    case "host": {
      if (args[1] !== "probe" || args[2] !== "claude" || args.length > 4) {
        throw new Error("Usage: tk host probe claude [--live]");
      }
      const live = args[3] === "--live";
      if (args.length === 4 && !live) throw new Error("Unknown host probe option.");
      printJson(await (live ? runClaudeLiveProbe() : inspectClaudeCode()));
      return 0;
    }
    case "ipc":
      if (args[1] !== "serve") throw new Error("Usage: tk ipc serve --socket <path> [--mission <id>]");
      if (args.length === 6 && args[4] === "--mission" && args[5]) {
        await serveMission(socketOption(args.slice(2, 4)), args[5]);
      } else {
        await serve(socketOption(args.slice(2)));
      }
      return 0;
    default:
      throw new Error(`Unknown command: ${args[0]}`);
  }
}

if (import.meta.main) {
  runCli(process.argv.slice(2))
    .then((exitCode) => {
      process.exitCode = exitCode;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`tk: ${message}`);
      process.exitCode = 1;
    });
}
