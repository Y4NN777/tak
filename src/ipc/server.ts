import { timingSafeEqual } from "node:crypto";
import { createServer, type Server, type Socket } from "node:net";
import { chmod, stat, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import { ipcRequestSchema } from "./protocol.js";
import type { HostReport } from "../hosts/types.js";

const MAX_REQUEST_BYTES = 16 * 1024;
const DEFAULT_MAX_CONNECTIONS = 32;
const DEFAULT_IDLE_TIMEOUT_MS = 30_000;
const DEFAULT_OPERATION_TIMEOUT_MS = 10_000;
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 5_000;
const OVERLOADED_SOCKET_TIMEOUT_MS = 250;
const connectionsByServer = new WeakMap<Server, Set<Socket>>();

export interface IpcServerOptions {
  grant?: {
    mission: string;
    token: string;
    inspect(): { state: string; head: number; enabled: boolean };
  };
  maxConnections?: number;
  idleTimeoutMs?: number;
  operationTimeoutMs?: number;
}

type HostLister = (signal: AbortSignal) => HostReport[] | Promise<HostReport[]>;

function reply(socket: Socket, response: object): void {
  socket.end(`${JSON.stringify(response)}\n`);
}

function rejected(code: string, message: string): object {
  return {
    schemaVersion: 1,
    status: "rejected",
    error: { code, message },
  };
}

function handleSocket(
  socket: Socket,
  listHosts: HostLister,
  connections: Set<Socket>,
  maxConnections: number,
  idleTimeoutMs: number,
  operationTimeoutMs: number,
  grant: IpcServerOptions["grant"],
): void {
  const overLimit = connections.size >= maxConnections;
  connections.add(socket);
  if (overLimit) {
    socket.setTimeout(Math.min(idleTimeoutMs, OVERLOADED_SOCKET_TIMEOUT_MS), () =>
      socket.destroy(),
    );
    socket.once("error", () => socket.destroy());
    socket.once("close", () => connections.delete(socket));
    reply(socket, rejected("SERVER_BUSY", "IPC connection limit reached."));
    return;
  }
  socket.setEncoding("utf8");

  let input = "";
  let finished = false;
  let processing = false;
  let operationTimer: NodeJS.Timeout | undefined;
  let operationController: AbortController | undefined;

  const cleanup = () => {
    if (operationTimer) clearTimeout(operationTimer);
    operationController?.abort();
  };

  const reject = (code: string, message: string) => {
    if (finished) return;
    finished = true;
    cleanup();
    reply(socket, rejected(code, message));
  };

  socket.setTimeout(idleTimeoutMs, () => {
    if (finished) socket.destroy();
    else reject("IDLE_TIMEOUT", "IPC request exceeded the idle timeout.");
  });

  socket.on("data", (chunk: string) => {
    if (finished) return;
    if (processing) {
      reject("TRAILING_DATA", "IPC request must contain exactly one frame.");
      return;
    }
    input += chunk;
    if (Buffer.byteLength(input, "utf8") > MAX_REQUEST_BYTES) {
      reject("REQUEST_TOO_LARGE", "IPC request exceeds the 16 KiB limit.");
      return;
    }

    const newline = input.indexOf("\n");
    if (newline < 0) return;
    if (input.slice(newline + 1).length > 0) {
      reject("TRAILING_DATA", "IPC request must contain exactly one frame.");
      return;
    }

    let value: unknown;
    try {
      value = JSON.parse(input.slice(0, newline).replace(/\r$/, ""));
    } catch (error) {
      if (error instanceof SyntaxError) {
        reject("INVALID_JSON", "IPC request must be valid JSON.");
        return;
      }
      throw error;
    }

    const parsed = ipcRequestSchema.safeParse(value);
    if (!parsed.success) {
      reject("INVALID_REQUEST", "IPC request does not match a supported command.");
      return;
    }

    if (parsed.data.command === "mission.inspect") {
      const { mission, token } = parsed.data;
      if (!grant || mission !== grant.mission || !/^[0-9a-f]{64}$/.test(grant.token) ||
          !timingSafeEqual(Buffer.from(token), Buffer.from(grant.token))) {
        reject("UNAUTHORIZED", "A matching mission grant is required.");
        return;
      }
      try {
        const { state, head, enabled } = grant.inspect();
        finished = true;
        reply(socket, { schemaVersion: 1, status: "accepted", result: { state, head, enabled } });
      } catch {
        reject("UNAVAILABLE", "Mission status unavailable.");
      }
      return;
    }

    processing = true;
    const controller = new AbortController();
    operationController = controller;
    operationTimer = setTimeout(() => {
      controller.abort();
      reject("OPERATION_TIMEOUT", "IPC host discovery exceeded its deadline.");
    }, operationTimeoutMs);

    Promise.resolve()
      .then(() => listHosts(controller.signal))
      .then((reports) => {
        if (finished) return;
        finished = true;
        cleanup();
        reply(socket, {
          schemaVersion: 1,
          status: "accepted",
          result: reports,
        });
      })
      .catch(() => {
        reject("HOST_DISCOVERY_FAILED", "IPC host discovery failed.");
      });
  });

  socket.on("end", () => {
    if (!finished && !processing && input.length > 0) {
      reject("INCOMPLETE_REQUEST", "IPC request must end with a newline.");
    }
  });

  socket.on("close", () => {
    if (!finished) {
      finished = true;
      cleanup();
    }
    connections.delete(socket);
  });

  socket.on("error", () => {
    if (!finished) {
      finished = true;
      cleanup();
    }
  });
}

export async function startIpcServer(
  socketPath: string,
  listHosts: HostLister,
  options: IpcServerOptions = {},
): Promise<Server> {
  const maxConnections = options.maxConnections ?? DEFAULT_MAX_CONNECTIONS;
  const idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
  const operationTimeoutMs = options.operationTimeoutMs ?? DEFAULT_OPERATION_TIMEOUT_MS;
  for (const [name, value] of Object.entries({
    maxConnections,
    idleTimeoutMs,
    operationTimeoutMs,
  })) {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new RangeError(`${name} must be a positive integer.`);
    }
  }

  const directory = await stat(dirname(socketPath));
  if (
    !directory.isDirectory() ||
    (typeof process.getuid === "function" && directory.uid !== process.getuid()) ||
    (directory.mode & 0o077) !== 0
  ) {
    throw new Error("IPC socket parent must be a user-owned private directory (mode 0700 or stricter).");
  }

  const connections = new Set<Socket>();
  const server = createServer((socket) =>
    handleSocket(
      socket,
      listHosts,
      connections,
      maxConnections,
      idleTimeoutMs,
      operationTimeoutMs,
      options.grant,
    ),
  );
  connectionsByServer.set(server, connections);
  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => reject(error);
    server.once("error", onError);
    server.listen(socketPath, () => {
      server.removeListener("error", onError);
      resolve();
    });
  });

  try {
    await chmod(socketPath, 0o600);
  } catch (error) {
    await closeIpcServer(server, socketPath);
    throw error;
  }
  return server;
}

export async function closeIpcServer(
  server: Server,
  socketPath: string,
  timeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
): Promise<void> {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError("IPC shutdown timeout must be a positive integer.");
  }
  const connections = connectionsByServer.get(server);
  await new Promise<void>((resolve, reject) => {
    let closed = false;
    const forceClose = setTimeout(() => {
      for (const socket of connections ?? []) socket.destroy();
    }, timeoutMs);

    const onClosed = (error?: Error) => {
      if (closed) return;
      closed = true;
      clearTimeout(forceClose);
      if (error) {
        reject(error);
        return;
      }
      resolve();
    };

    if (!server.listening) {
      onClosed();
    } else {
      server.close(onClosed);
    }
  });

  try {
    await unlink(socketPath);
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) {
      throw error;
    }
  }
}
