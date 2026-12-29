import { inspectCodex } from "./codex.js";
import { CommandError, inspectClaudeCode, type CommandRunner } from "./claude-code.js";
import { fakeHostReport } from "./fake.js";
import { manualHostReport } from "./manual.js";
import type { HostReport } from "./types.js";

export interface HostRegistryOptions {
  executable?: string;
  codexExecutable?: string;
  runner?: CommandRunner;
  now?: () => number;
  ttlMs?: number;
}

export interface HostRegistry {
  listReports(signal?: AbortSignal): Promise<HostReport[]>;
  invalidate(): void;
}

interface DiscoveryFlight {
  controller: AbortController;
  promise: Promise<HostReport[]>;
  consumers: number;
  settled: boolean;
}

export function createHostRegistry(options: HostRegistryOptions = {}): HostRegistry {
  const executable = options.executable ?? process.env.TAK_CLAUDE_BIN ?? "claude";
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? 30_000;
  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0) {
    throw new RangeError("Host discovery cache TTL must be a positive integer.");
  }

  let cached: { report: HostReport[]; expiresAt: number } | undefined;
  let inFlight: DiscoveryFlight | undefined;
  let generation = 0;

  const getReports = (signal?: AbortSignal): Promise<HostReport[]> => {
    if (signal?.aborted) {
      return Promise.reject(new CommandError("CANCELLED", "Host discovery was cancelled."));
    }
    if (cached && now() < cached.expiresAt) return Promise.resolve(cached.report);

    let flight = inFlight;
    if (!flight) {
      const requestGeneration = generation;
      const controller = new AbortController();
      const request = Promise.all([inspectClaudeCode(executable, options.runner, controller.signal),
        inspectCodex(options.codexExecutable, options.runner, controller.signal)])
        .then((report) => {
          if (generation === requestGeneration) {
            cached = { report, expiresAt: now() + ttlMs };
          }
          return report;
        })
        .finally(() => {
          if (flight) flight.settled = true;
          if (inFlight === flight) inFlight = undefined;
        });
      flight = { controller, promise: request, consumers: 0, settled: false };
      inFlight = flight;
    }

    flight.consumers += 1;
    return new Promise<HostReport[]>((resolve, reject) => {
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        signal?.removeEventListener("abort", onAbort);
        flight!.consumers -= 1;
        if (flight!.consumers === 0 && !flight!.settled) flight!.controller.abort();
      };
      const onAbort = () => {
        release();
        reject(new CommandError("CANCELLED", "Host discovery was cancelled."));
      };

      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) {
        onAbort();
        return;
      }

      flight!.promise.then(
        (report) => {
          if (released) return;
          release();
          resolve(report);
        },
        (error: unknown) => {
          if (released) return;
          release();
          reject(error);
        },
      );
    });
  };

  return {
    async listReports(signal) {
      const agents = await getReports(signal);
      return [manualHostReport, fakeHostReport, ...agents];
    },
    invalidate() {
      generation += 1;
      inFlight?.controller.abort();
      cached = undefined;
      inFlight = undefined;
    },
  };
}

const defaultRegistry = createHostRegistry();

export function listHostReports(signal?: AbortSignal): Promise<HostReport[]> {
  return defaultRegistry.listReports(signal);
}

export function invalidateHostReports(): void {
  defaultRegistry.invalidate();
}
