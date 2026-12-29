import { request as benchmarkRequest } from "../benchmarks/client.js";
import { createConnection, type Socket } from "node:net";
import { chmodSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { closeIpcServer, startIpcServer } from "../src/ipc/server.js";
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
      } finally {
        socket.end();
      }
    });
    socket.on("connect", () => socket.write(value));
  });
}

function connect(socketPath: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(socketPath);
    socket.once("error", reject);
    socket.once("connect", () => resolve(socket));
  });
}

function readResponse(socket: Socket): Promise<unknown> {
  return new Promise((resolve, reject) => {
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
      } finally {
        socket.end();
      }
    });
  });
}

describe("Unix IPC", () => {
  it("keeps the benchmark client connected during asynchronous discovery", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-test-"));
    temporaryDirectories.push(directory);
    const socketPath = join(directory, "tak.sock");
    const server = await startIpcServer(socketPath, async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return [fakeHostReport];
    });
    try {
      await expect(benchmarkRequest(socketPath)).resolves.toBeUndefined();
    } finally {
      await closeIpcServer(server, socketPath);
    }
  });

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
      await closeIpcServer(server, socketPath);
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

  it("rejects malformed and oversized request frames", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-frames-"));
    temporaryDirectories.push(directory);
    const socketPath = join(directory, "tak.sock");
    const server = await startIpcServer(socketPath, () => [fakeHostReport]);

    try {
      await expect(request(socketPath, "{not-json}\n")).resolves.toMatchObject({
        status: "rejected",
        error: { code: "INVALID_JSON" },
      });
      await expect(request(socketPath, `${"x".repeat(16 * 1024 + 1)}\n`)).resolves.toMatchObject({
        status: "rejected",
        error: { code: "REQUEST_TOO_LARGE" },
      });
    } finally {
      await closeIpcServer(server, socketPath);
    }
  });

  it("rejects trailing data that arrives after host discovery starts", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-trailing-"));
    temporaryDirectories.push(directory);
    const socketPath = join(directory, "tak.sock");
    let operationStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      operationStarted = resolve;
    });
    const server = await startIpcServer(socketPath, (signal) => {
      operationStarted?.();
      return new Promise((resolve) => {
        signal.addEventListener("abort", () => resolve([fakeHostReport]), { once: true });
      });
    });

    try {
      const client = await connect(socketPath);
      const response = readResponse(client);
      client.write(`${JSON.stringify({ schemaVersion: 1, command: "hosts.list" })}\n`);
      await started;
      client.write("{}\n");
      await expect(response).resolves.toMatchObject({
        status: "rejected",
        error: { code: "TRAILING_DATA" },
      });
    } finally {
      await closeIpcServer(server, socketPath);
    }
  });

  it("bounds idle clients and host-discovery operations", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-bounds-"));
    temporaryDirectories.push(directory);
    const socketPath = join(directory, "tak.sock");
    const server = await startIpcServer(
      socketPath,
      (signal) =>
        new Promise((resolve) => {
          signal.addEventListener("abort", () => resolve([fakeHostReport]), { once: true });
        }),
      { idleTimeoutMs: 200, operationTimeoutMs: 25 },
    );

    try {
      const idleSocket = await connect(socketPath);
      await expect(readResponse(idleSocket)).resolves.toMatchObject({
        status: "rejected",
        error: { code: "IDLE_TIMEOUT" },
      });

      await expect(
        request(socketPath, `${JSON.stringify({ schemaVersion: 1, command: "hosts.list" })}\n`),
      ).resolves.toMatchObject({
        status: "rejected",
        error: { code: "OPERATION_TIMEOUT" },
      });
    } finally {
      await closeIpcServer(server, socketPath);
    }
  });

  it("rejects excess connections and cancels work when a client disconnects", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-concurrency-"));
    temporaryDirectories.push(directory);
    const socketPath = join(directory, "tak.sock");
    let operationStarted: (() => void) | undefined;
    let operationAborted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      operationStarted = resolve;
    });
    const aborted = new Promise<void>((resolve) => {
      operationAborted = resolve;
    });
    const server = await startIpcServer(
      socketPath,
      (signal) =>
        new Promise((resolve) => {
          operationStarted?.();
          signal.addEventListener(
            "abort",
            () => {
              operationAborted?.();
              resolve([fakeHostReport]);
            },
            { once: true },
          );
        }),
      { maxConnections: 1, idleTimeoutMs: 2_000, operationTimeoutMs: 2_000 },
    );

    try {
      const firstClient = await connect(socketPath);
      firstClient.write(`${JSON.stringify({ schemaVersion: 1, command: "hosts.list" })}\n`);
      await started;
      await expect(
        request(socketPath, `${JSON.stringify({ schemaVersion: 1, command: "hosts.list" })}\n`),
      ).resolves.toMatchObject({
        status: "rejected",
        error: { code: "SERVER_BUSY" },
      });
      firstClient.destroy();
      await aborted;
    } finally {
      await closeIpcServer(server, socketPath);
    }
  });

  it("reports host-discovery failures instead of accepting a failed response", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-error-"));
    temporaryDirectories.push(directory);
    const socketPath = join(directory, "tak.sock");
    const server = await startIpcServer(socketPath, () => {
      throw new Error("private diagnostic");
    });

    try {
      await expect(
        request(socketPath, `${JSON.stringify({ schemaVersion: 1, command: "hosts.list" })}\n`),
      ).resolves.toMatchObject({
        status: "rejected",
        error: { code: "HOST_DISCOVERY_FAILED", message: "IPC host discovery failed." },
      });
    } finally {
      await closeIpcServer(server, socketPath);
    }
  });

  it("forces idle clients closed at the shutdown deadline and removes the socket", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tak-ipc-shutdown-"));
    temporaryDirectories.push(directory);
    const socketPath = join(directory, "tak.sock");
    const server = await startIpcServer(
      socketPath,
      () => [fakeHostReport],
      { idleTimeoutMs: 10_000 },
    );
    const client = await connect(socketPath);
    const clientClosed = new Promise<void>((resolve) => client.once("close", resolve));

    await closeIpcServer(server, socketPath, 25);
    await clientClosed;
    expect(() => statSync(socketPath)).toThrow();
  });
});

it("I3 limits host inspection to a single grant and never accepts human commands", async () => {
  const directory = mkdtempSync(join(tmpdir(), "tak-grant-"));
  temporaryDirectories.push(directory);
  const socketPath = join(directory, "tak.sock");
  const mission = "e8e07dc3-9b26-48e1-a043-47c6824e83fe";
  const token = "a".repeat(64);
  const server = await startIpcServer(socketPath, () => [], {
    grant: { mission, token, inspect: () => ({ state: "paused", head: 2, enabled: true }) },
  });
  const send = (extra: object = {}) => request(socketPath, JSON.stringify({
    schemaVersion: 1, command: "mission.inspect", mission, token, ...extra,
  }) + "\n");
  try {
    await expect(send()).resolves.toMatchObject({ status: "accepted", result: { state: "paused" } });
    for (const bad of [{ token: "b".repeat(64) }, { mission: "38c8e2d4-914e-4d95-acd4-f4aa82ae22c4" },
      { command: "intent.confirm" }, { command: "data.delete" }, { actor: "human" }]) {
      const response = await send(bad);
      expect(response).toMatchObject({ status: "rejected" });
      expect(JSON.stringify(response)).not.toContain(token);
    }
  } finally {
    await closeIpcServer(server, socketPath);
  }
});
