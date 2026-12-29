import { z } from "zod";
import type { TurnHost } from "../ports/turn.js";
import { parseTerminal, inspectClaudeCode, runCommand, type CommandRunner } from "./claude-code.js";

// Explicit opt-in only. This port never starts a new session or a native goal loop.
export function claudeTurnHost(executable?: string, runner: CommandRunner = runCommand): TurnHost {
  let recipient: string | null = null;
  return {
    interruptible: false,
    async refresh() {
      recipient = null;
      if (!executable) return null;
      try {
        const host = await inspectClaudeCode(executable, runner);
        if (host.probeMode === "--safe-mode" && host.advertisedCapabilities.resume && host.version) {
          recipient = JSON.stringify(["claude-code", executable, host.version, "safe-mode", "no-tools"]);
        }
      } catch { return null; }
      return recipient;
    },
    async start(turn, signal) {
      if (!executable || !recipient || turn.recipient !== recipient || !z.uuid().safeParse(turn.session).success) {
        return { status: "unknown" };
      }
      const args = ["--resume", turn.session, "--safe-mode", "--print", "--output-format", "json", "--tools", "", "--", turn.prompt];
      const result = await runner(executable, args, { cwd: process.cwd(), signal, timeoutMs: 90_000 });
      if (result.status !== 0 || result.signal) return { status: "unknown" };
      let parsed;
      try { parsed = parseTerminal(result.stdout, "Claude Code continuation"); }
      catch { return { status: "unknown" }; }
      if (parsed.session_id !== turn.session) return { status: "unknown" };
      return { status: "finished", session: turn.session, event: parsed.uuid, response: parsed.result };
    },
  };
}
