# Tak

**Your intent. Unbroken.**

Give your coding agent a goal once. Tak clarifies your intent, maintains relevant context, adapts instructions as work progresses, recovers from failed attempts, and keeps the agent working until the outcome is verified or your intervention is needed.

Tak is an intent-driven control layer for coding agents. Tak is a coined short name inspired by the Hebrew תקום in Isaiah 46:10, evoking a purpose that stands until its fulfillment; it is not a literal Hebrew word. The wordmark is `tak.` and the CLI executable is `tk`.

## What Tak does

- Turns a developer's request into a confirmed goal with constraints and acceptance criteria.
- Maintains relevant context and project decisions across agent turns and interruptions.
- Composes the next instruction from observed progress and remaining work, continuing automatically where supported and authorized.
- Recovers selectively from failed attempts without silently undoing valid work or restoring obsolete decisions.
- Verifies outcomes against current evidence, pauses at limits, and asks for human judgment when necessary.

Tak integrates with existing coding agents rather than replacing their execution environments. Native automation depends on host capabilities. It does not guarantee that every goal can be completed.

## Bootstrap commands

```bash
tk hosts
tk host probe claude
tk host probe claude --live
tk ipc serve --socket /path/to/private-directory/tak.sock
```

`tk hosts` lists manual, test-only fake, and detected Claude Code capabilities. The live probe makes two model requests, disables Claude tools, uses a temporary empty working directory, and may incur provider charges and create Claude Code session history. Run it only when explicitly authorized. IPC accepts read-only `hosts.list` requests and requires a user-owned private parent directory.

## Status

Tak is pre-release. [TODO.md](TODO.md) is the source of live story status and blockers; [PROGRESS.md](PROGRESS.md) records observed checks, results and limitations. Do not infer native host capability or release readiness from fixtures or documentation.

The package requires Node.js 22.12 or later. Run `npm ci`, `npm run build`, and `npm test` to build and verify the current bootstrap. The `tk` executable is available through the package's `bin` entry after local linking or installation; no global installation is performed by this repository.

## Documentation

1. [Problem](docs/PROBLEM.md) — users, problems, goals and success criteria.
2. [Specification](docs/SPEC.md) — nine scenarios, 36 acceptance checks and the IL-01–IL-10 implementation plan.
3. [System design](docs/DESIGN.md) — mission, intent, mandate, context, continuation, verification and recovery.
4. [Software architecture](docs/ARCHITECTURE.md) — component boundaries, contracts, stack and deployment.
5. [LikeC4 models](docs/architecture/) — structure, interactions and deployment.

## Working on Tak

[Agent guidance](AGENTS.md) · [Work queue](TODO.md) · [Build evidence](PROGRESS.md) · [Code review instructions](REVIEW.md) · [Git workflow](docs/GIT_WORKFLOW.md) · [AI-use policy and records](AI_USAGE.md)

Start with IL-01 in the work queue. Follow ETF and verify each acceptance check before claiming completion.

## Engineering principles

Preserve the intent. Sustain the progress. Recover from failure. Prove the outcome.
