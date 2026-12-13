import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { noHostCapabilities, type HostReport } from "./types.js";

const claudeResponseSchema = z.object({
  session_id: z.string().min(1),
  result: z.string(),
  is_error: z.boolean().optional(),
});

export interface CommandResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}

export type CommandRunner = (
  executable: string,
  args: string[],
  options: { cwd: string; timeoutMs: number },
) => CommandResult;

const runCommand: CommandRunner = (executable, args, options) => {
  const result = spawnSync(executable, args, {
    cwd: options.cwd,
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    timeout: options.timeoutMs,
    shell: false,
  });

  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    ...(result.error ? { error: result.error } : {}),
  };
};

function commandText(result: CommandResult): string {
  return `${result.stdout}\n${result.stderr}`.trim();
}

function hasOption(help: string, option: string): boolean {
  return new RegExp(`(^|\\s)${option}(?=\\s|,|$)`, "m").test(help);
}

function runSuccessful(
  runner: CommandRunner,
  executable: string,
  args: string[],
  cwd: string,
  operation: string,
): CommandResult {
  const result = runner(executable, args, { cwd, timeoutMs: 90_000 });
  if (result.error) {
    throw new Error(`${operation} could not run: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = result.stderr.trim();
    throw new Error(
      `${operation} exited with status ${String(result.status)}${detail ? `: ${detail}` : ""}`,
    );
  }
  return result;
}

export function parseClaudeResponse(output: string, operation = "Claude Code probe") {
  let value: unknown;
  try {
    value = JSON.parse(output);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`${operation} returned invalid JSON.`);
    }
    throw error;
  }

  const response = claudeResponseSchema.safeParse(value);
  if (!response.success) {
    throw new Error(`${operation} returned no valid session receipt or result.`);
  }
  if (response.data.is_error) {
    throw new Error(`${operation} returned an error receipt.`);
  }
  return response.data;
}

export function inspectClaudeCode(
  executable = "claude",
  runner: CommandRunner = runCommand,
): HostReport {
  const versionResult = runner(executable, ["--version"], {
    cwd: process.cwd(),
    timeoutMs: 10_000,
  });
  const errorCode =
    versionResult.error && "code" in versionResult.error ? versionResult.error.code : undefined;
  if (errorCode === "ENOENT") {
    return {
      id: "claude-code",
      label: "Claude Code",
      availability: "unavailable",
      detail: "The `claude` executable was not found on PATH.",
      capabilities: noHostCapabilities(),
      evidence: ["claude --version: executable not found"],
    };
  }
  if (versionResult.error) {
    throw new Error(`Could not inspect Claude Code: ${versionResult.error.message}`);
  }
  if (versionResult.status !== 0) {
    throw new Error(`claude --version exited with status ${String(versionResult.status)}.`);
  }

  const version = commandText(versionResult);
  const helpResult = runner(executable, ["--help"], {
    cwd: process.cwd(),
    timeoutMs: 10_000,
  });
  const help = commandText(helpResult);
  const print = hasOption(help, "--print") || hasOption(help, "-p");
  const jsonOutput = hasOption(help, "--output-format");
  const resume = hasOption(help, "--resume") || hasOption(help, "-r");
  const tools = hasOption(help, "--tools");
  const canSubmit = helpResult.status === 0 && print && jsonOutput && tools;
  const canResume = canSubmit && resume;
  const capabilities = noHostCapabilities();
  capabilities.submitTurn = canSubmit;
  capabilities.resume = canResume;
  capabilities.nativeInference = canSubmit;

  return {
    id: "claude-code",
    label: "Claude Code",
    availability: "available",
    detail: canResume
      ? "Print-mode submission and session resume flags are present; a live probe is still required."
      : "Installed, but the documented safe print/JSON/resume path was not fully observed in --help.",
    capabilities,
    evidence: [
      `claude --version: ${version}`,
      `claude --help exited with status ${String(helpResult.status)}`,
      `Observed flags: ${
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
    version,
  };
}

export function runClaudeLiveProbe(
  executable = "claude",
  runner: CommandRunner = runCommand,
): { host: string; version: string; status: "passed"; turnReceipt: boolean; resumeReceipt: boolean } {
  const report = inspectClaudeCode(executable, runner);
  if (report.availability !== "available" || !report.capabilities.submitTurn || !report.capabilities.resume) {
    throw new Error(`Claude Code live probe is blocked: ${report.detail}`);
  }

  const workDirectory = mkdtempSync(join(tmpdir(), "tak-claude-probe-"));
  try {
    const token = `TAK_PROBE_${randomUUID().replaceAll("-", "")}`;
    const first = parseClaudeResponse(
      runSuccessful(
        runner,
        executable,
        ["--print", "--output-format", "json", "--tools", "", "--bare", `Reply with exactly this token and nothing else: ${token}`],
        workDirectory,
        "Claude Code turn probe",
      ).stdout,
      "Claude Code turn probe",
    );
    if (first.result.trim() !== token) {
      throw new Error("Claude Code turn probe did not return the expected response.");
    }

    const second = parseClaudeResponse(
      runSuccessful(
        runner,
        executable,
        [
          "--resume",
          first.session_id,
          "--print",
          "--output-format",
          "json",
          "--tools",
          "",
          "--bare",
          `Reply with exactly this token and nothing else: ${token}`,
        ],
        workDirectory,
        "Claude Code resume probe",
      ).stdout,
      "Claude Code resume probe",
    );
    if (second.session_id !== first.session_id || second.result.trim() !== token) {
      throw new Error("Claude Code did not return a matching receipt for the resumed session.");
    }

    return {
      host: "claude-code",
      version: report.version ?? "unknown",
      status: "passed",
      turnReceipt: true,
      resumeReceipt: true,
    };
  } finally {
    rmSync(workDirectory, { recursive: true, force: true });
  }
}
