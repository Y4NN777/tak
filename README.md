# Tak

**Your intent. Unbroken.**

Tak is an intent-driven control layer for coding agents. It aims to help a developer express a goal once, then carry applicable confirmed decisions forward as work progresses—without bypassing human authority. Tak combines intent, context, continuation, verification and recovery to improve three outcomes: fewer avoidable user interactions, more useful and faithful information, and more effective execution.

These are product goals, not claims that the current pre-release implementation has met them. Native automation depends on host capabilities; a discovered pattern is not an authorized rule, and fewer tokens do not by themselves mean better results.

## What Tak is designed to do

- Turns a developer's request into a confirmed goal with constraints and acceptance criteria.
- Maintains relevant context and project decisions across agent turns and interruptions.
- Proposes the next instruction from observed progress and remaining work, continuing automatically only where supported and authorized.
- Recovers selectively from failed attempts without silently undoing valid work or restoring obsolete decisions.
- Verifies outcomes against current evidence, pauses at limits, and asks for human judgment when necessary.

Tak is designed to work with existing coding agents rather than replace their execution environments. Native automation depends on host capabilities. It does not guarantee that every goal can be completed.

## Bootstrap commands

```bash
tk hosts
tk host probe claude
tk host probe claude --live
tk ipc serve --socket /path/to/private-directory/tak.sock
```

`tk hosts` lists manual, test-only fake, and detected Claude Code capabilities. The live probe makes two model requests, disables Claude tools, uses a temporary empty working directory, and may incur provider charges and create Claude Code session history. Run it only when explicitly authorized. IPC accepts read-only `hosts.list` requests and requires a user-owned private parent directory.
Set `TAK_CLAUDE_BIN` to a trusted executable path or command name to select a Claude Code wrapper. The live probe prefers `--safe-mode` for signed-in users and falls back to `--bare` on older clients advertising it. The second turn must recall the first token in the same session.

Send one newline-terminated JSON request per connection. Keep the client open until the server ends the response. Closing the client early cancels pending discovery.

## Status

Tak is pre-release. [TODO.md](TODO.md) is the source of live story status and blockers; [PROGRESS.md](PROGRESS.md) records observed checks, results and limitations. Do not infer native host capability or release readiness from fixtures or documentation.

The package requires Node.js 22.20 or later. Run `npm ci` and `npm run quality` to typecheck, test, build and verify package contents. GitHub Actions checks the minimum Node.js version and Node.js 24 for pull requests to `develop` and `main`, and for pushes to `develop`. The `tk` executable is available through the package's `bin` entry after local linking or installation; no global installation is performed by this repository.

Run `npm run benchmark:ipc` to measure sequential local `hosts.list` socket latency, throughput, event-loop delay, process CPU and RSS. The benchmark uses the actual host-discovery path and does not make live model requests.

## Documentation

1. [Problem](docs/PROBLEM.md) — users, problems, goals and success criteria.
2. [Specification](docs/SPEC.md) — nine scenarios, 46 acceptance checks and the IL-01–IL-10 implementation plan.
3. [System design](docs/DESIGN.md) — mission, intent, mandate, context, continuation, verification and recovery.
4. [Software architecture](docs/ARCHITECTURE.md) — component boundaries, contracts, stack and deployment.
5. [LikeC4 models](docs/architecture/) — structure, interactions and deployment.

## Working on Tak

[Agent guidance](AGENTS.md) · [Work queue](TODO.md) · [Build evidence](PROGRESS.md) · [Code review instructions](REVIEW.md) · [AI-use policy and records](AI_USAGE.md)

Start with the first unblocked story in the work queue. Follow ETF and verify each acceptance check before claiming completion.

## Engineering principles

Preserve the intent. Sustain the progress. Recover from failure. Prove the outcome.
