import { join } from "node:path";
import type { Agent, NativeHost } from "../ports/native.js";
import { runCommand, type CommandRunner } from "./claude-code.js";
import { receive } from "./native-protocol.js";

export function nativeHost(agent: Agent, executable: string, run: CommandRunner = runCommand): NativeHost {
  if (!executable.trim()) throw Error("NO_NATIVE_HOST");
  return {
    agent, executable,
    async start(input, cwd, signal, file) {
      const args = agent === "claude"
        ? ["--print", "--safe-mode", "--restricted", "--strict-mcp-config", "--no-session-persistence",
          "--permission-mode", "dontAsk", "--output-format", ...(file
            ? ["stream-json", "--verbose", "--tools", "Read,Edit", "--allowedTools", "Read,Edit"]
            : ["json", "--tools", ""])]
        : ["exec", "--ephemeral", "--ignore-user-config", "--skip-git-repo-check", "--json",
          "--sandbox", file ? "workspace-write" : "read-only", "--disable", "shell_tool", "--disable", "multi_agent",
          "-c", "sandbox_workspace_write.exclude_slash_tmp=true", "-c", "sandbox_workspace_write.exclude_tmpdir_env_var=true",
          "-c", 'web_search="disabled"', "-"];
      const result = await run(executable, args, { cwd, input, signal, timeoutMs: 90_000 });
      if (result.status !== 0 || result.signal) throw Error("NATIVE_EXIT");
      const targets = typeof file === "string" ? [file] : file;
      return receive(agent, result.stdout, targets?.map(path => join(cwd, path)));
    },
  };
}
