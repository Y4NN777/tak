import { createServer, type Server, type Socket } from "node:net";
import { chmod, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { ipcRequestSchema } from "./protocol.js";
import type { HostReport } from "../hosts/types.js";

const MAX_REQUEST_BYTES = 16 * 1024;

function reply(socket: Socket, response: object): void {
  socket.end(`${JSON.stringify(response)}\n`);
}

function handleSocket(socket: Socket, listHosts: () => HostReport[]): void {
  socket.setEncoding("utf8");
  let input = "";
  let replied = false;

  const reject = (code: string, message: string) => {
    if (!replied) {
      replied = true;
      reply(socket, {
        schemaVersion: 1,
        status: "rejected",
        error: { code, message },
      });
    }
  };

  socket.on("data", (chunk: string) => {
    if (replied) return;
    input += chunk;
    if (Buffer.byteLength(input, "utf8") > MAX_REQUEST_BYTES) {
      reject("REQUEST_TOO_LARGE", "IPC request exceeds the 16 KiB limit.");
      return;
    }

    const newline = input.indexOf("\n");
    if (newline < 0) return;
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

    replied = true;
    reply(socket, {
      schemaVersion: 1,
      status: "accepted",
      result: listHosts(),
    });
  });

  socket.on("end", () => {
    if (!replied && input.length > 0) {
      reject("INCOMPLETE_REQUEST", "IPC request must end with a newline.");
    }
  });
}

export async function startIpcServer(
  socketPath: string,
  listHosts: () => HostReport[],
): Promise<Server> {
  const directory = await stat(dirname(socketPath));
  if (
    !directory.isDirectory() ||
    (typeof process.getuid === "function" && directory.uid !== process.getuid()) ||
    (directory.mode & 0o077) !== 0
  ) {
    throw new Error("IPC socket parent must be a user-owned private directory (mode 0700 or stricter).");
  }

  const server = createServer((socket) => handleSocket(socket, listHosts));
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
    await new Promise<void>((resolve, reject) =>
      server.close((closeError) => (closeError ? reject(closeError) : resolve())),
    );
    throw error;
  }
  return server;
}
