import { createConnection } from "node:net";
import { chmodSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { startIpcServer } from "../src/ipc/server.js";
import { fakeHostReport } from "../src/hosts/fake.js";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function request(socketPath: string, value: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(socketPath);
    let response = "";
    socket.setEncoding("utf8");
    socket.once("error", reject);
    socket.on("data", (chunk: string) => {
      response += chunk;
    });
    socket.on("end", () => {
      try {
        resolve(JSON.parse(response));
      } catch (error) {
        reject(error);
      }
    });
    socket.on("connect", () => socket.write(value));
  });
}

describe("Unix IPC", () => {
  it("serves a validated host-list request through a private socket", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-test-"));
    temporaryDirectories.push(directory);
    const socketPath = join(directory, "tak.sock");
    const server = await startIpcServer(socketPath, () => [fakeHostReport]);

    try {
      expect(statSync(socketPath).mode & 0o777).toBe(0o600);
      await expect(
        request(socketPath, `${JSON.stringify({ schemaVersion: 1, command: "hosts.list" })}\n`),
      ).resolves.toEqual({
        schemaVersion: 1,
        status: "accepted",
        result: [fakeHostReport],
      });
      await expect(request(socketPath, '{"schemaVersion":1,"command":"unknown"}\n')).resolves.toMatchObject({
        status: "rejected",
        error: { code: "INVALID_REQUEST" },
      });
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });

  it("refuses to bind a socket under a non-private directory", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-public-"));
    temporaryDirectories.push(directory);
    chmodSync(directory, 0o755);

    await expect(startIpcServer(join(directory, "tak.sock"), () => [fakeHostReport])).rejects.toThrow(
      /user-owned private directory/,
    );
  });
});
