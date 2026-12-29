import type { Agent, NativeHost } from "../ports/native.js";
import { runCommand, type CommandRunner } from "./claude-code.js";
import { receive } from "./native-protocol.js";

export function nativeHost(agent: Agent, executable: string, run: CommandRunner = runCommand): NativeHost {
  if (!executable.trim()) throw Error("NO_NATIVE_HOST");
  return {
    agent, executable,
    async start(input, cwd, signal) {
      const args = agent === "claude"
        ? ["--print", "--safe-mode", "--restricted", "--strict-mcp-config", "--no-session-persistence",
          "--permission-mode", "dontAsk", "--output-format", "json", "--tools", ""]
        : ["exec", "--ephemeral", "--ignore-user-config", "--skip-git-repo-check", "--json",
          "--sandbox", "read-only", "--disable", "shell_tool", "--disable", "multi_agent",
          "-c", 'web_search="disabled"', "-"];
      const result = await run(executable, args, { cwd, input, signal, timeoutMs: 90_000 });
      if (result.status !== 0 || result.signal) throw Error("NATIVE_EXIT");
      return receive(agent, result.stdout);
    },
  };
}
