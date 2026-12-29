import { expect, it } from "vitest";
import { runCommand } from "../src/hosts/claude-code.js";

it("delivers bounded UTF-8 to stdin without passing the prompt in argv", async () => {
  const result = await runCommand(process.execPath, ["-e", "process.stdin.pipe(process.stdout)"],
    { cwd: process.cwd(), timeoutMs: 3000, input: "olé" });
  expect(result.stdout).toBe("olé");
  await expect(runCommand("unused", [], { cwd: ".", timeoutMs: 500, input: "€".repeat(65536) }))
    .rejects.toThrow("INPUT_LIMIT");
});
