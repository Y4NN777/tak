import { expect, it } from "vitest";
import { runCommand } from "../src/hosts/claude-code.js";

it("delivers bounded UTF-8 to stdin without passing the prompt in argv", async () => {
  const result = await runCommand(process.execPath, ["-e", "process.stdin.pipe(process.stdout)"],
    { cwd: process.cwd(), timeoutMs: 3000, input: "olé" });
  expect(result.stdout).toBe("olé");
  await expect(runCommand("unused", [], { cwd: ".", timeoutMs: 500, input: "€".repeat(65536) }))
    .rejects.toThrow("INPUT_LIMIT");
});

it.each(["codex", "claude"] as const)("starts %s with restricted tools in the supplied directory", async agent => {
  const { nativeHost } = await import("../src/hosts/native.js");
  const host = nativeHost(agent, "trusted", async (exe, args, options) => {
    expect(exe).toBe("trusted");
    expect(args).not.toContain("request");
    expect(options).toMatchObject({ cwd: "scratch", input: "request" });
    if (agent === "codex") {
      expect(args).toEqual(expect.arrayContaining(["--ignore-user-config", "--ephemeral", "read-only", "shell_tool"]));
    } else {
      expect(args).toEqual(expect.arrayContaining(["--restricted", "--safe-mode", "--tools", ""]));
    }
    return { status: 1, signal: null, stdout: "secret", stderr: "" };
  });
  await expect(host.start("request", "scratch", new AbortController().signal)).rejects.toThrow("NATIVE_EXIT");
});
