import { describe, expect, it } from "vitest";
import {
  inspectClaudeCode,
  parseClaudeResponse,
  runClaudeLiveProbe,
  type CommandRunner,
} from "../src/hosts/claude-code.js";
import { FakeHostAdapter, fakeHostReport } from "../src/hosts/fake.js";
import { ManualHostAdapter, manualHostReport } from "../src/hosts/manual.js";

describe("host adapters", () => {
  it("keeps fake capabilities visibly separate from the manual and real host paths", () => {
    expect(fakeHostReport.availability).toBe("test-only");
    expect(fakeHostReport.capabilities.submitTurn).toBe(true);
    expect(fakeHostReport.capabilities.idempotentSubmit).toBe(false);
    expect(manualHostReport.availability).toBe("available");
    expect(manualHostReport.capabilities.submitTurn).toBe(false);
  });

  it("accepts only a valid structured turn receipt", () => {
    expect(parseClaudeResponse('{"session_id":"s-1","result":"ok"}')).toEqual({
      session_id: "s-1",
      result: "ok",
    });
    expect(() => parseClaudeResponse("not json")).toThrow(/invalid JSON/);
    expect(() => parseClaudeResponse('{"result":"ok"}')).toThrow(/no valid session receipt/);
  });

  it("reports missing Claude Code without inventing capabilities", () => {
    const report = inspectClaudeCode("claude", () => ({
      status: null,
      stdout: "",
      stderr: "",
      error: Object.assign(new Error("not found"), { code: "ENOENT" }),
    }));
    expect(report.availability).toBe("unavailable");
    expect(report.capabilities.submitTurn).toBe(false);
    expect(report.capabilities.resume).toBe(false);
  });

  it("requires and exercises the real adapter's turn and resume receipt path", () => {
    const calls: string[][] = [];
    const runner: CommandRunner = (_executable, args) => {
      calls.push(args);
      if (args[0] === "--version") {
        return { status: 0, stdout: "Claude Code 2.1.1", stderr: "" };
      }
      if (args[0] === "--help") {
        return {
          status: 0,
          stdout: "-p, --print --output-format --resume --tools",
          stderr: "",
        };
      }

      const prompt = args.at(-1) ?? "";
      const token = prompt.match(/TAK_PROBE_[0-9a-f]+/)?.[0] ?? "";
      return {
        status: 0,
        stdout: JSON.stringify({ session_id: "probe-session", result: token }),
        stderr: "",
      };
    };

    expect(runClaudeLiveProbe("claude", runner)).toEqual({
      host: "claude-code",
      version: "Claude Code 2.1.1",
      status: "passed",
      turnReceipt: true,
      resumeReceipt: true,
    });
    const turnCalls = calls.filter((args) => args.includes("--print"));
    expect(turnCalls).toHaveLength(2);
    expect(turnCalls.every((args) => args.includes("--tools") && args.includes("") && args.includes("--bare"))).toBe(true);
    expect(turnCalls[1]).toContain("probe-session");
  });

  it("distinguishes a simulated turn receipt from a manual handoff", async () => {
    const fake = await new FakeHostAdapter().submitTurn({ prompt: "test" });
    const manual = await new ManualHostAdapter().submitTurn({ prompt: "test" });
    expect(fake).toMatchObject({ host: "fake", status: "accepted" });
    expect(manual).toEqual({ host: "manual", status: "manual-handoff", prompt: "test" });
  });
});
