#!/usr/bin/env node
import { stat } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { inspectClaudeCode, runClaudeLiveProbe } from "./hosts/claude-code.js";
import { listHostReports } from "./hosts/index.js";
import { closeIpcServer, startIpcServer } from "./ipc/server.js";

const help = `Tak — Your intent. Unbroken.

Usage:
  tk hosts
  tk host probe claude [--live]
  tk ipc serve --socket <path>
  tk --help
`;

function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

function socketOption(args: string[]): string {
  const index = args.indexOf("--socket");
  const value = index >= 0 ? args[index + 1] : undefined;
  if (!value || index !== 0 || args.length !== 2) {
    throw new Error("Usage: tk ipc serve --socket <path>");
  }
  return value;
}

async function serve(socketPath: string): Promise<void> {
  const server = await startIpcServer(socketPath, listHostReports);
  let socketStat: Awaited<ReturnType<typeof stat>>;
  try {
    socketStat = await stat(socketPath);
  } catch (error) {
    await closeIpcServer(server, socketPath);
    throw error;
  }
  if (!socketStat.isSocket()) {
    await closeIpcServer(server, socketPath);
    throw new Error(`IPC path is not a Unix socket: ${socketPath}`);
  }
  console.log(`Tak IPC listening at ${socketPath}`);

  await new Promise<void>((resolve, reject) => {
    const stop = () => {
      process.removeListener("SIGTERM", stop);
      process.removeListener("SIGINT", stop);
      void closeIpcServer(server, socketPath).then(resolve, reject);
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
}

export async function runCli(args: string[]): Promise<number> {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    console.log(help);
    return 0;
  }

  switch (args[0]) {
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
      if (args[1] !== "serve") throw new Error("Usage: tk ipc serve --socket <path>");
      await serve(socketOption(args.slice(2)));
      return 0;
    default:
      throw new Error(`Unknown command: ${args[0]}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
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
