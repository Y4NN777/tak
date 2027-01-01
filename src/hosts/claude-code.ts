import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { noHostCapabilities, type HostReport } from "./types.js";

const MAX_COMMAND_OUTPUT_BYTES = 256 * 1024;
const DEFAULT_KILL_GRACE_MS = 250;
const LIVE_COMMAND_TIMEOUT_MS = 90_000;
const LIVE_PROBE_TIMEOUT_MS = 180_000;

export const claudeResponseSchema = z.object({
  session_id: z.string().min(1),
  result: z.string(),
  is_error: z.boolean().optional(),
});

const terminalReceipt = claudeResponseSchema.extend({
  session_id: z.uuid(), type: z.literal("result"), is_error: z.literal(false), uuid: z.uuid(),
});

export function parseTerminal(output: string, operation: string) {
  const receipt = terminalReceipt.safeParse(parseOutput(output, operation));
  if (!receipt.success) throw Error(operation + " returned an invalid terminal receipt.");
  return receipt.data;
}

export type CommandErrorCode =
  | "SPAWN_FAILED"
  | "TIMEOUT"
  | "CANCELLED"
  | "OUTPUT_LIMIT"
  | "NON_ZERO_EXIT";

export interface CommandErrorOptions {
  systemCode?: string;
  exitCode?: number | null;
  signal?: NodeJS.Signals | null;
}

export class CommandError extends Error {
  readonly code: CommandErrorCode;
  readonly systemCode?: string;
  readonly exitCode?: number | null;
  readonly signal?: NodeJS.Signals | null;

  constructor(code: CommandErrorCode, message: string, options: CommandErrorOptions = {}) {
    super(message);
    this.name = "CommandError";
    this.code = code;
    if (options.systemCode !== undefined) this.systemCode = options.systemCode;
    if (options.exitCode !== undefined) this.exitCode = options.exitCode;
    if (options.signal !== undefined) this.signal = options.signal;
  }
}

export interface CommandOptions {
  env?:NodeJS.ProcessEnv;
  input?: string;
  cwd: string;
  timeoutMs: number;
  signal?: AbortSignal;
  maxOutputBytes?: number;
  killGraceMs?: number;
}

export interface CommandResult {
  status: number | null;
  stdout: string;
  stderr: string;
  signal: NodeJS.Signals | null;
}

export type CommandRunner = (
  executable: string,
  args: string[],
  options: CommandOptions,
) => Promise<CommandResult>;

function commandErrorFromSignal(signal: AbortSignal): CommandError {
  if (signal.reason instanceof CommandError) return signal.reason;
  return new CommandError("CANCELLED", "The host command was cancelled.");
}

export const runCommand: CommandRunner = (executable, args, options) => {
  const maxOutputBytes = options.maxOutputBytes ?? MAX_COMMAND_OUTPUT_BYTES;
  const killGraceMs = options.killGraceMs ?? DEFAULT_KILL_GRACE_MS;
  if (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs <= 0) {
    return Promise.reject(new RangeError("Command timeout must be a positive integer."));
  }
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes <= 0) {
    return Promise.reject(new RangeError("Command output limit must be a positive integer."));
  }
  if (!Number.isSafeInteger(killGraceMs) || killGraceMs < 0) {
    return Promise.reject(new RangeError("Command kill grace must be a non-negative integer."));
  }
  if (options.signal?.aborted) {
    return Promise.reject(commandErrorFromSignal(options.signal));
  }

  if (options.input && Buffer.byteLength(options.input) > 65536) return Promise.reject(Error("INPUT_LIMIT"));
  const child = spawn(executable, args, {
    env:options.env,
    cwd: options.cwd,
    shell: false,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });

  return new Promise<CommandResult>((resolve, reject) => {
    let settled = false;
    let pendingFailure: CommandError | undefined;
    let timeout: NodeJS.Timeout | undefined;
    let killTimer: NodeJS.Timeout | undefined;
    let outputBytes = 0;
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];

    const cleanup = () => {
      if (timeout) clearTimeout(timeout);
      if (killTimer) clearTimeout(killTimer);
      options.signal?.removeEventListener("abort", onAbort);
    };

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const terminate = (error: CommandError) => {
      if (settled || pendingFailure) return;
      pendingFailure = error;
      if (child.exitCode !== null || child.signalCode !== null) {
        fail(error);
        return;
      }

      child.kill("SIGTERM");
      killTimer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) {
          child.kill("SIGKILL");
        }
      }, killGraceMs);
      killTimer.unref();
    };

    const onAbort = () => {
      if (options.signal) terminate(commandErrorFromSignal(options.signal));
    };

    const collect = (target: Buffer[], chunk: Buffer) => {
      if (settled || pendingFailure) return;
      if (outputBytes + chunk.byteLength > maxOutputBytes) {
        terminate(
          new CommandError("OUTPUT_LIMIT", "The host command exceeded its output limit."),
        );
        return;
      }
      target.push(chunk);
      outputBytes += chunk.byteLength;
    };

    child.stdin.on("error", () => terminate(new CommandError("SPAWN_FAILED", "HOST_INPUT_FAILED")));
    child.stdin.end(options.input);
    child.stdout.on("data", (chunk: Buffer) => collect(stdout, chunk));
    child.stderr.on("data", (chunk: Buffer) => collect(stderr, chunk));
    child.once("error", (error: NodeJS.ErrnoException) => {
      fail(
        new CommandError("SPAWN_FAILED", "The host command could not be started.", {
          ...(error.code ? { systemCode: error.code } : {}),
        }),
      );
    });
    child.once("close", (status, signal) => {
      if (pendingFailure) {
        fail(pendingFailure);
        return;
      }
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        status,
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
        signal,
      });
    });

    timeout = setTimeout(
      () => terminate(new CommandError("TIMEOUT", "The host command exceeded its deadline.")),
      options.timeoutMs,
    );
    timeout.unref();
    options.signal?.addEventListener("abort", onAbort, { once: true });
    if (options.signal?.aborted) onAbort();
  });
};

function commandText(result: CommandResult): string {
  return `${result.stdout}\n${result.stderr}`.trim();
}

function hasOption(help: string, option: string): boolean {
  return new RegExp(`(^|\\s)${option}(?=\\s|,|$)`, "m").test(help);
}

async function runSuccessful(
  runner: CommandRunner,
  executable: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
  operation: string,
  signal?: AbortSignal,
): Promise<CommandResult> {
  let result: CommandResult;
  try {
    result = await runner(executable, args, {
      cwd,
      timeoutMs,
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (error instanceof CommandError) {
      throw new CommandError(error.code, `${operation} failed (${error.code}).`, {
        ...(error.systemCode ? { systemCode: error.systemCode } : {}),
        ...(error.exitCode !== undefined ? { exitCode: error.exitCode } : {}),
        ...(error.signal !== undefined ? { signal: error.signal } : {}),
      });
    }
    throw error;
  }
  if (result.status !== 0) {
    throw new CommandError("NON_ZERO_EXIT", `${operation} exited unsuccessfully.`, {
      exitCode: result.status,
      signal: result.signal,
    });
  }
  return result;
}

function unavailableReport(): HostReport {
  return {
    id: "claude-code",
    label: "Claude Code",
    availability: "unavailable",
    detail: "The `claude` executable was not found on PATH.",
    capabilities: noHostCapabilities(),
    advertisedCapabilities: noHostCapabilities(),
    experimentallyVerifiedCapabilities: noHostCapabilities(),
    evidence: ["claude --version: executable not found"],
  };
}

function parseOutput(output: string, operation: string): unknown {
  try { return JSON.parse(output); }
  catch { throw Error(operation + " returned invalid JSON."); }
}

export function parseClaudeResponse(output: string, operation = "Claude Code probe") {
  const value = parseOutput(output, operation);
  const response = claudeResponseSchema.safeParse(value);
  if (!response.success) {
    throw new Error(`${operation} returned no valid session receipt or result.`);
  }
  if (response.data.is_error) {
    throw new Error(`${operation} returned an error receipt.`);
  }
  return response.data;
}

export async function inspectClaudeCode(
  executable = process.env.TAK_CLAUDE_BIN ?? "claude",
  runner: CommandRunner = runCommand,
  signal?: AbortSignal,
): Promise<HostReport & { probeMode?: "--safe-mode" | "--bare" }> {
  let versionResult: CommandResult;
  try {
    versionResult = await runSuccessful(
      runner,
      executable,
      ["--version"],
      process.cwd(),
      10_000,
      "Claude Code version inspection",
      signal,
    );
  } catch (error) {
    if (error instanceof CommandError && error.systemCode === "ENOENT") {
      return unavailableReport();
    }
    throw error;
  }
  const version = commandText(versionResult);
  const helpResult = await runSuccessful(
    runner,
    executable,
    ["--help"],
    process.cwd(),
    10_000,
    "Claude Code help inspection",
    signal,
  );
  const help = commandText(helpResult);
  const print = hasOption(help, "--print") || hasOption(help, "-p");
  const jsonOutput = hasOption(help, "--output-format");
  const resume = hasOption(help, "--resume") || hasOption(help, "-r");
  const tools = hasOption(help, "--tools");
  const probeMode = hasOption(help, "--safe-mode") ? "--safe-mode"
    : hasOption(help, "--bare") ? "--bare" : undefined;
  const canSubmit = helpResult.status === 0 && print && jsonOutput && tools;
  const canResume = canSubmit && resume;
  const advertisedCapabilities = noHostCapabilities();
  advertisedCapabilities.submitTurn = canSubmit;
  advertisedCapabilities.resume = canResume;
  advertisedCapabilities.nativeInference = canSubmit;

  return {
    id: "claude-code",
    label: "Claude Code",
    availability: "available",
    detail: canResume
      ? "Print-mode submission and session resume are advertised; a live probe is still required."
      : "Installed, but the documented safe print/JSON/resume path was not fully observed in --help.",
    capabilities: noHostCapabilities(),
    advertisedCapabilities,
    experimentallyVerifiedCapabilities: noHostCapabilities(),
    evidence: [
      `claude --version: ${version}`,
      `Capabilities advertised by claude --help: ${
        [
          print ? "print" : undefined,
          jsonOutput ? "JSON output" : undefined,
          resume ? "resume" : undefined,
          tools ? "tool restriction" : undefined,
        ]
          .filter((flag) => flag !== undefined)
          .join(", ") || "none"
      }`,
    ],
    ...(probeMode ? { probeMode } : {}),
    version,
  };
}

function createDeadlineSignal(
  parentSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; dispose: () => void } {
  const deadline = new AbortController();
  const timer = setTimeout(
    () => deadline.abort(new CommandError("TIMEOUT", "The live host probe exceeded its deadline.")),
    timeoutMs,
  );
  timer.unref();
  return {
    signal: parentSignal
      ? AbortSignal.any([parentSignal, deadline.signal])
      : deadline.signal,
    dispose: () => clearTimeout(timer),
  };
}

export interface ClaudeLiveProbeResult {
  host: "claude-code";
  version: string;
  status: "passed";
  advertisedCapabilities: HostReport["advertisedCapabilities"];
  experimentallyVerifiedCapabilities: HostReport["experimentallyVerifiedCapabilities"];
  turnReceipt: boolean;
  resumeReceipt: boolean;
}

export async function runClaudeLiveProbe(
  executable = process.env.TAK_CLAUDE_BIN ?? "claude",
  runner: CommandRunner = runCommand,
  signal?: AbortSignal,
): Promise<ClaudeLiveProbeResult> {
  const deadline = createDeadlineSignal(signal, LIVE_PROBE_TIMEOUT_MS);
  try {
    const report = await inspectClaudeCode(executable, runner, deadline.signal);
    if (
      report.availability !== "available" ||
      !report.advertisedCapabilities.submitTurn ||
      !report.advertisedCapabilities.resume
    ) {
      throw new Error(`Claude Code live probe is blocked: ${report.detail}`);
    }

    if (!report.probeMode) throw new Error("No supported Claude Code isolation mode advertised.");
    const flags = ["--print", "--output-format", "json", "--tools", "", report.probeMode];
    const workDirectory = await mkdtemp(join(tmpdir(), "tak-claude-probe-"));
    try {
      const token = `TAK_PROBE_${randomUUID().replaceAll("-", "")}`;
      const first = parseTerminal(
        (
          await runSuccessful(
            runner,
            executable,
            [
              ...flags,
              `Reply with exactly this token and nothing else: ${token}`,
            ],
            workDirectory,
            LIVE_COMMAND_TIMEOUT_MS,
            "Claude Code turn probe",
            deadline.signal,
          )
        ).stdout,
        "Claude Code turn probe",
      );
      if (first.result.trim() !== token) {
        throw new Error("Claude Code turn probe did not return the expected response.");
      }

      const second = parseTerminal(
        (
          await runSuccessful(
            runner,
            executable,
            [
              "--resume",
              first.session_id,
              ...flags,
              "Repeat the token from the previous turn exactly, with no other text.",
            ],
            workDirectory,
            LIVE_COMMAND_TIMEOUT_MS,
            "Claude Code resume probe",
            deadline.signal,
          )
        ).stdout,
        "Claude Code resume probe",
      );
      if (second.session_id !== first.session_id || second.result.trim() !== token) {
        throw new Error("Claude Code did not return a matching receipt for the resumed session.");
      }
      if (first.uuid === second.uuid) {
        throw Error("Claude Code resume requires distinct successful event receipts.");
      }

      return {
        host: "claude-code",
        version: report.version ?? "unknown",
        status: "passed",
        advertisedCapabilities: report.advertisedCapabilities,
        experimentallyVerifiedCapabilities: {
          ...noHostCapabilities(),
          submitTurn: true,
          resume: true,
          nativeInference: true,
        },
        turnReceipt: true,
        resumeReceipt: true,
      };
    } finally {
      await rm(workDirectory, { recursive: true, force: true });
    }
  } finally {
    deadline.dispose();
  }
}
