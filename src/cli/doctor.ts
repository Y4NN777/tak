import { inspectClaudeCode } from "../hosts/claude-code.js";

export async function doctor(home = process.env.TAK_HOME, executable = process.env.TAK_CLAUDE_BIN) {
  let storage = "unavailable";
  try {
    const { openLocal } = await import("./local.js");
    const local = openLocal(home);
    try { local.list(); storage = "ready"; }
    finally { local.close(); }
  } catch { /* Report a failed check without exposing local paths or database errors. */ }
  const host = await inspectClaudeCode(executable).catch(() => null);
  const advertised = host?.probeMode === "--safe-mode" && host.advertisedCapabilities.resume;
  return {
    platform: process.platform, node: process.version, storage,
    claude: host?.availability ?? "inspection-failed",
    continuation: executable && advertised ? "advertised" : "manual",
    inference: "not-run",
    guidance: storage !== "ready" ? "Check the private TAK_HOME permissions, SQLite binding and migrations." :
      !executable ? "Set TAK_CLAUDE_BIN to opt into continuation." :
      !advertised ? "Use manual handoff. Inspect the host with tk hosts." :
      "Confirm a real session separately before relying on native resume.",
  };
}
