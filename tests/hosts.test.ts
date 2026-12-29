import { describe, expect, it } from "vitest";
import {
  CommandError,
  inspectClaudeCode,
  parseClaudeResponse,
  runClaudeLiveProbe,
  runCommand,
  type CommandRunner,
} from "../src/hosts/claude-code.js";
import { FakeHostAdapter, fakeHostReport } from "../src/hosts/fake.js";
import { createHostRegistry } from "../src/hosts/index.js";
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

  it("reports missing Claude Code without inventing capabilities", async () => {
    const report = await inspectClaudeCode("claude", async () => {
      throw new CommandError("SPAWN_FAILED", "Could not start host.", {
        systemCode: "ENOENT",
      });
    });
    expect(report.availability).toBe("unavailable");
    expect(report.capabilities.submitTurn).toBe(false);
    expect(report.capabilities.resume).toBe(false);
    expect(report.advertisedCapabilities.submitTurn).toBe(false);
    expect(report.experimentallyVerifiedCapabilities.submitTurn).toBe(false);
  });

  it("keeps advertised flags separate from experimentally verified capabilities", async () => {
    const runner: CommandRunner = async (_executable, args) => ({
      status: 0,
      stdout:
        args[0] === "--version"
          ? "Claude Code 2.1.1"
          : "-p, --print --output-format --resume --tools --safe-mode",
      stderr: "",
      signal: null,
    });

    const report = await inspectClaudeCode("claude", runner);
    expect(report.availability).toBe("available");
    expect(report.capabilities.submitTurn).toBe(false);
    expect(report.advertisedCapabilities.submitTurn).toBe(true);
    expect(report.advertisedCapabilities.resume).toBe(true);
    expect(report.experimentallyVerifiedCapabilities.submitTurn).toBe(false);
  });

  it("reports a non-zero help command as an explicit inspection failure", async () => {
    const runner: CommandRunner = async (_executable, args) => ({
      status: args[0] === "--help" ? 2 : 0,
      stdout: args[0] === "--version" ? "Claude Code 2.1.1" : "",
      stderr: "",
      signal: null,
    });

    await expect(inspectClaudeCode("claude", runner)).rejects.toMatchObject({
      code: "NON_ZERO_EXIT",
    });
  });

  it("requires and exercises the real adapter's turn and resume receipt path", async () => {
    const calls: string[][] = [];
    let remembered = "";
    const runner: CommandRunner = async (_executable, args) => {
      calls.push(args);
      if (args[0] === "--version") {
        return { status: 0, stdout: "Claude Code 2.1.1", stderr: "", signal: null };
      }
      if (args[0] === "--help") {
        return {
          status: 0,
          stdout: "-p, --print --output-format --resume --tools --safe-mode",
          stderr: "",
          signal: null,
        };
      }

      const prompt = args.at(-1) ?? "";
      if (!args.includes("--resume")) remembered = prompt.match(/TAK_PROBE_[0-9a-f]+/)?.[0] ?? "";
      return {
        status: 0,
        stdout: JSON.stringify({ type: "result", session_id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", uuid: crypto.randomUUID(), is_error: false, result: remembered }),
        stderr: "",
        signal: null,
      };
    };

    await expect(runClaudeLiveProbe("claude", runner)).resolves.toEqual({
      host: "claude-code",
      version: "Claude Code 2.1.1",
      status: "passed",
      advertisedCapabilities: {
        observe: false,
        readContext: false,
        interceptSubmission: false,
        submitTurn: true,
        resume: true,
        stop: false,
        replaceContext: false,
        nativeInference: true,
        idempotentSubmit: false,
      },
      experimentallyVerifiedCapabilities: {
        observe: false,
        readContext: false,
        interceptSubmission: false,
        submitTurn: true,
        resume: true,
        stop: false,
        replaceContext: false,
        nativeInference: true,
        idempotentSubmit: false,
      },
      turnReceipt: true,
      resumeReceipt: true,
    });
    const turnCalls = calls.filter((args) => args.includes("--print"));
    expect(turnCalls).toHaveLength(2);
    expect(remembered).not.toBe("");
    expect(turnCalls[1]?.join(" ")).not.toContain(remembered);
    expect(turnCalls.every((args) => args.includes("--tools") && args.includes("") && args.includes("--safe-mode"))).toBe(true);
    expect(turnCalls[1]).toContain("aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa");
  });

  it("rejects a matching session that can only echo the current prompt", async () => {
    const echo: CommandRunner = async (_, args) => ({
      status: 0,
      signal: null,
      stderr: "",
      stdout: args.includes("--help") ? "--print --output-format --resume --tools --safe-mode"
        : args.includes("--version") ? "Claude Code fixture"
        : JSON.stringify({
            type: "result", session_id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", is_error: false, uuid: crypto.randomUUID(),
            result: args.at(-1)?.match(/TAK_PROBE_[0-9a-f]+/)?.[0] ?? "unknown",
          }),
    });
    await expect(runClaudeLiveProbe("claude", echo)).rejects.toThrow(/matching receipt/);
  });

  it("distinguishes a simulated turn receipt from a manual handoff", async () => {
    const fake = await new FakeHostAdapter().submitTurn({ prompt: "test" });
    const manual = await new ManualHostAdapter().submitTurn({ prompt: "test" });
    expect(fake).toMatchObject({ host: "fake", status: "accepted" });
    expect(manual).toEqual({ host: "manual", status: "manual-handoff", prompt: "test" });
  });

  it("caches capability discovery, coalesces concurrent reads, and supports invalidation", async () => {
    let calls = 0;
    let now = 1_000;
    const runner: CommandRunner = async (_executable, args) => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return {
        status: 0,
        stdout:
          args[0] === "--version"
            ? "Claude Code 2.1.1"
            : "-p, --print --output-format --resume --tools --safe-mode",
        stderr: "",
        signal: null,
      };
    };
    const registry = createHostRegistry({
      runner,
      now: () => now,
      ttlMs: 100,
    });

    const firstReads = await Promise.all([registry.listReports(), registry.listReports()]);
    expect(calls).toBe(3);
    expect(firstReads[0]?.[2]?.advertisedCapabilities.resume).toBe(true);

    await registry.listReports();
    expect(calls).toBe(3);

    now += 101;
    await registry.listReports();
    expect(calls).toBe(6);

    registry.invalidate();
    await registry.listReports();
    expect(calls).toBe(9);
  });

  it("cancels shared discovery only after its last caller disconnects", async () => {
    let finishVersion: ((result: {
      status: number;
      stdout: string;
      stderr: string;
      signal: null;
    }) => void) | undefined;
    let startVersion: (() => void) | undefined;
    let underlyingAborted = false;
    const versionStarted = new Promise<void>((resolve) => {
      startVersion = resolve;
    });
    const runner: CommandRunner = async (_executable, args, options) => {
      if (args[0] !== "--version") {
        return {
          status: 0,
          stdout: "-p, --print --output-format --resume --tools --safe-mode",
          stderr: "",
          signal: null,
        };
      }
      options.signal?.addEventListener("abort", () => {
        underlyingAborted = true;
      });
      startVersion?.();
      return new Promise((resolve) => {
        finishVersion = resolve;
      });
    };
    const registry = createHostRegistry({ runner });
    const firstController = new AbortController();
    const firstRead = registry.listReports(firstController.signal);
    await versionStarted;
    const secondRead = registry.listReports();

    firstController.abort();
    await expect(firstRead).rejects.toMatchObject({ code: "CANCELLED" });
    expect(underlyingAborted).toBe(false);

    finishVersion?.({
      status: 0,
      stdout: "Claude Code 2.1.1",
      stderr: "",
      signal: null,
    });
    await expect(secondRead).resolves.toHaveLength(4);
    expect(underlyingAborted).toBe(false);
  });
});

describe("bounded host subprocesses", () => {
  const commandOptions = {
    cwd: process.cwd(),
    timeoutMs: 2_000,
  };

  it("returns structured cancellation when an operation is aborted", async () => {
    const controller = new AbortController();
    const operation = runCommand(
      process.execPath,
      ["-e", "setTimeout(() => {}, 10000)"],
      { ...commandOptions, signal: controller.signal },
    );
    setTimeout(() => controller.abort(), 50);

    await expect(operation).rejects.toMatchObject({
      code: "CANCELLED",
    });
  });

  it("terminates commands that exceed their deadline", async () => {
    await expect(
      runCommand(
        process.execPath,
        ["-e", "setTimeout(() => {}, 10000)"],
        { cwd: process.cwd(), timeoutMs: 50, killGraceMs: 50 },
      ),
    ).rejects.toMatchObject({
      code: "TIMEOUT",
    });
  });

  it("terminates commands when combined output exceeds its configured bound", async () => {
    await expect(
      runCommand(
        process.execPath,
        [
          "-e",
          'process.stdout.write("x".repeat(700)); process.stderr.write("y".repeat(700)); setTimeout(() => {}, 10000)',
        ],
        { cwd: process.cwd(), timeoutMs: 2_000, maxOutputBytes: 1_024 },
      ),
    ).rejects.toMatchObject({
      code: "OUTPUT_LIMIT",
    });
  });
});

it("I1 does not certify resume from a replay of the first host event", async () => {
  const uuid = crypto.randomUUID();
  let token = "";
  const replay: CommandRunner = async (_, args) => {
    token ||= args.at(-1)?.match(/TAK_PROBE_[0-9a-f]+/)?.[0] ?? "";
    return { status: 0, signal: null, stderr: "",
      stdout: args.includes("--help") ? "--print --output-format --resume --tools --safe-mode"
        : args.includes("--version") ? "Claude Code fixture"
        : JSON.stringify({ type: "result", session_id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", result: token, is_error: false, uuid }) };
  };
  await expect(runClaudeLiveProbe("claude", replay)).rejects.toThrow(/distinct/);
});

it("I1 rejects a nonterminal or unresumable first response before a second call", async () => {
  let calls = 0;
  const invalid: CommandRunner = async (_, args) => {
    const help = args.includes("--help"), version = args.includes("--version");
    if (!help && !version) calls++;
    return { status: 0, signal: null, stderr: "",
      stdout: help ? "--print --output-format --resume --tools --safe-mode"
        : version ? "Claude Code fixture"
        : JSON.stringify({ session_id: "invalid", uuid: "a", is_error: false,
            result: args.at(-1)?.match(/TAK_PROBE_[0-9a-f]+/)?.[0] ?? "" }) };
  };
  await expect(runClaudeLiveProbe("claude", invalid)).rejects.toThrow(/terminal/);
  expect(calls).toBe(1);
});

it("I1 keeps malformed host output out of probe diagnostics", async () => {
  const runner: CommandRunner = async (_, args) => ({ status: 0, signal: null, stderr: "",
    stdout: args.includes("--help") ? "--print --output-format --resume --tools --safe-mode"
      : args.includes("--version") ? "Claude Code fixture" : "SYNTHETIC_PRIVATE_TEXT" });
  await expect(runClaudeLiveProbe("claude", runner)).rejects.toThrow("returned invalid JSON");
});

it("discovers Codex exec options without inferring native evidence or calling a model", async () => {
  const calls:string[] = [];
  const registry = createHostRegistry({codexExecutable:"second",runner:async (exe,args) => {
    if (exe === "second") calls.push(args.join(" "));
    return {status:0, signal:null,stdout:"--json --ephemeral --ignore-user-config --sandbox",stderr:""};
  }});
  const [a,b] = await Promise.all([registry.listReports(),registry.listReports()]);
  expect(a).toEqual(b);
  expect(calls).toEqual(["exec --help"]);
  expect(a.find(r => r.id === "codex")).toMatchObject({ availability:"available",
    advertisedCapabilities:{submitTurn:true,resume:false},experimentallyVerifiedCapabilities:{submitTurn:false} });
});
