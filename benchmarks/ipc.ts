import { createConnection } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir, platform, release } from "node:os";
import { join } from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { listHostReports } from "../src/hosts/index.js";
import { startIpcServer } from "../src/ipc/server.js";

const sampleCount = 1000;

function request(socketPath: string): Promise<void> {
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
      socket.end('{"schemaVersion":1,"command":"hosts.list"}\n');
    });
  });
}

function percentile(samples: number[], fraction: number): number {
  return samples[Math.ceil(samples.length * fraction) - 1] ?? 0;
}

async function main(): Promise<void> {
  const directory = mkdtempSync(join(tmpdir(), "tak-ipc-benchmark-"));
  const socketPath = join(directory, "tak.sock");
  const server = await startIpcServer(socketPath, listHostReports);
  const eventLoopDelay = monitorEventLoopDelay({ resolution: 1 });
  const cpuStart = process.cpuUsage();
  const samples: number[] = [];

  eventLoopDelay.enable();
  const benchmarkStarted = performance.now();
  try {
    for (let index = 0; index < sampleCount; index += 1) {
      const requestStarted = performance.now();
      await request(socketPath);
      samples.push(performance.now() - requestStarted);
    }
  } finally {
    eventLoopDelay.disable();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    rmSync(directory, { recursive: true, force: true });
  }

  const elapsedMs = performance.now() - benchmarkStarted;
  const cpu = process.cpuUsage(cpuStart);
  samples.sort((left, right) => left - right);

  console.log(
    JSON.stringify(
      {
        benchmark: "sequential Unix-socket hosts.list",
        environment: {
          os: `${platform()} ${release()}`,
          node: process.version,
        },
        workload: {
          samples: sampleCount,
          concurrency: 1,
          durationMs: elapsedMs,
        },
        latencyMs: {
          p50: percentile(samples, 0.5),
          p95: percentile(samples, 0.95),
          p99: percentile(samples, 0.99),
        },
        throughputRequestsPerSecond: (sampleCount / elapsedMs) * 1000,
        eventLoopDelayP99Ms: eventLoopDelay.percentile(99) / 1e6,
        processCpuMicros: cpu,
        processRssBytesAfterWorkload: process.memoryUsage().rss,
      },
      null,
      2,
    ),
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`IPC benchmark failed: ${message}`);
  process.exitCode = 1;
});
