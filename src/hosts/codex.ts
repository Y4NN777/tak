import { runCommand, type CommandRunner } from "./claude-code.js";
import { noHostCapabilities, type HostReport } from "./types.js";

export async function inspectCodex(executable = process.env.TAK_CODEX_BIN ?? "codex",
  runner: CommandRunner = runCommand, signal?: AbortSignal): Promise<HostReport> {
  const report: HostReport = {
    id: "codex", label: "Codex CLI", availability: "unavailable", detail: "Could not inspect codex exec.",
    capabilities: noHostCapabilities(), advertisedCapabilities: noHostCapabilities(),
    experimentallyVerifiedCapabilities: noHostCapabilities(), evidence: [],
  };
  try {
    const result = await runner(executable, ["exec","--help"], {
      cwd: process.cwd(), timeoutMs: 10_000, ...(signal && { signal }),
    });
    if (result.status !== 0 || result.signal) return report;
    const flags = new Set(result.stdout.split(/\s+/));
    const supported = ["--json","--ephemeral","--ignore-user-config","--sandbox"].every(flag => flags.has(flag));
    return { ...report, availability: "available", evidence: ["exec --help"],
      detail: supported ? "Fresh JSON turns advertised. Account and editing unverified." : "Required exec flags missing.",
      advertisedCapabilities: { ...noHostCapabilities(), submitTurn: supported, observe: supported } };
  } catch (error) {
    if (signal?.aborted) throw error;
    return report;
  }
}
