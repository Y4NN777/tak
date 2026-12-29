import { createConnection } from "node:net";

export function request(socketPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(socketPath);
    let response = "";
    socket.setEncoding("utf8");
    socket.once("error", reject);
    socket.setTimeout(15_000, () => socket.destroy(new Error("Benchmark IPC deadline exceeded.")));
    socket.on("data", (chunk: string) => {
      response += chunk;
    });
    socket.on("end", () => {
      try {
        const value: unknown = JSON.parse(response);
        if (
          typeof value !== "object" ||
          value === null ||
          !("status" in value) ||
          value.status !== "accepted"
        ) {
          reject(new Error("Benchmark IPC request was not accepted."));
          return;
        }
        resolve();
      } catch (error) {
        reject(error);
      }
    });
    socket.on("connect", () => {
      socket.write('{"schemaVersion":1,"command":"hosts.list"}\n');
    });
  });
}
