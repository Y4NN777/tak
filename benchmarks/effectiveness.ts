import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCommand } from "../src/hosts/claude-code.js";
import { evaluate, samples } from "./tasks.js";

if (process.argv.length !== 3 || process.argv[2] !== "--live-eight") {
  throw Error("Explicit authorization for eight live requests required. Pass --live-eight only after approval.");
}

const binary = process.env.TAK_CLAUDE_BIN ?? "claude";
const directory = await mkdtemp(join(tmpdir(), "tak-host-"));
try {
  const version = await runCommand(binary, ["--version"], { cwd: directory, timeoutMs: 10000 });
  if (version.status !== 0) throw Error("HOST_UNAVAILABLE");
  console.log(JSON.stringify({ version: version.stdout.trim(), tools: false, timeoutMs: 90000 }));
  for (const task of await samples()) {
    for (const { prompt, format, prepMs } of task.arms) {
      const started = performance.now();
      const base = { task: task.name, format, prepMs, humanFollowups: 0, retries: 0, takInferenceTokens: 0 };
      try {
        const reply = await runCommand(binary, [
          "--safe-mode", "--print", "--no-session-persistence", "--tools", "",
          "--output-format", "json", "--model", "sonnet", "--effort", "low", prompt,
        ], { cwd: directory, timeoutMs: 90000 });
        const data = JSON.parse(reply.stdout);
        const result = reply.status === 0 && !data.is_error && typeof data.result === "string" ? data.result : null;
        const usage = data.usage;
        console.log(JSON.stringify({
          ...base, ms: performance.now() - started, verdict: evaluate(task, result),
          models: Object.keys(data.modelUsage ?? {}), turns: data.num_turns ?? null,
          input: usage?.input_tokens ?? null, cacheRead: usage?.cache_read_input_tokens ?? null,
          cacheWrite: usage?.cache_creation_input_tokens ?? null, output: usage?.output_tokens ?? null,
          usd: data.total_cost_usd ?? null,
        }));
      } catch {
        console.log(JSON.stringify({ ...base, ms: performance.now() - started, verdict: "incomplete" }));
      }
    }
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
