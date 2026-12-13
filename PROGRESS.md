# Tak — Progress

This file is the factual evidence log, not a live work queue. Story status and blockers are maintained in [TODO.md](TODO.md); acceptance criteria and story closure requirements are in [docs/SPEC.md](docs/SPEC.md). Record actual commands and results, including failures and checks not run. Do not report a criterion as passing without evidence.

## Supplied Frame and Design review

The supplied baseline records a static review of the product documents and models. Its original review did not execute implementation, functional acceptance, a real agent capability probe or diagram compilation. Current build evidence is recorded below; see root [REVIEW.md](REVIEW.md) for review guidance and baseline context.

## Build evidence — IL-01

- Replaced the tracked prompt-conversion app, browser export, web framework configuration and dependency set with the supplied Tak documentation and a new Node.js/strict TypeScript package.
- Added pinned SQLite, schema validation and test dependencies. Dependency versions and install-script approvals are in the package manifest; no separate dependency-license inventory is retained.
- Added a checksum-checked SQLite migration runner, manual and test-only fake host adapters, Claude Code CLI capability inspection and an explicitly opt-in two-turn/resume receipt probe.
- Added a newline-delimited JSON Unix socket exposing only the read-only `hosts.list` operation. The socket is mode 0600 and requires a user-owned private parent directory.

### Verification record

| Check | Result | Evidence |
|---|---|---|
| Implementation branch | Pass | Bootstrap work is on `tak-clean-start`; no IL-01 implementation commit was created. |
| `tk` PATH collision check | Pass | `type -a tk` reported not found before installation; no global installation performed. |
| Clean dependency install | Pass | `npm ci` completed; 0 vulnerabilities. npm install scripts are approved only for pinned `better-sqlite3@13.2.0` and `esbuild@0.28.2`. |
| Typecheck and tests | Pass | `npm run check` on Node 24.22.2; 3 test files and 8 tests passed. |
| Build and CLI | Pass | `npm run build`, `node dist/src/main.js --help`, and `node dist/src/main.js hosts`. |
| Unix IPC smoke | Pass | The focused tests exercised a real Unix socket, verified mode 0600, accepted `hosts.list`, rejected invalid requests, and refused a non-private parent. |
| Package contents | Pass | `npm pack --dry-run` confirmed the CLI, migration and baseline docs are included and tests excluded. |
| `claude` availability | Blocked | `command -v claude` reported no executable. `tk hosts` reports Claude Code unavailable with all native capabilities false. |
| Acceptance I1 / real continuation | Blocked, open | The opt-in `node dist/src/main.js host probe claude --live` stopped with exit 1 because Claude Code is not installed. No real turn or resume receipt was fabricated; fake-host tests are not acceptance evidence. |

The live Claude Code probe sends two fixed-token prompts with tools disabled and runs in an empty temporary working directory. It does not store prompts or model responses in Tak, but Claude Code may retain session history. The probe command was invoked but blocked before any model request because the CLI is absent.

## IL-01 systems-runtime baseline

- On Linux 6.8.0-1070-azure with Node.js v24.22.2 and npm 11.19.1, `npm ci` passed (47 packages, 0 vulnerabilities); `npm run check` passed (3 test files, 8 tests); `npm run build` passed; `npm pack --dry-run` passed (33 package files).
- Added `npm run benchmark:ipc`, a 1,000-sample sequential Unix-socket benchmark of the actual `hosts.list` path. It records runtime, workload, p50/p95/p99 latency, throughput, event-loop delay p99, process CPU and RSS after the workload.
- Before runtime changes, three runs on the same environment reported:

| Run | p50 ms | p95 ms | p99 ms | Event-loop delay p99 ms | Requests/s | Process CPU µs (user + system) | RSS bytes after workload |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 2.99 | 9.65 | 15.12 | 12.55 | 242.6 | 1,785,045 | 112,779,264 |
| 2 | 1.89 | 4.24 | 6.55 | 5.82 | 432.8 | 1,481,745 | 95,047,680 |
| 3 | 1.95 | 3.47 | 5.89 | 5.29 | 446.7 | 1,494,073 | 94,879,744 |

- These are baseline observations, not acceptance results. The workload is sequential at concurrency 1; `claude` is unavailable, so it measured the synchronous executable-not-found path, not real host execution. CPU excludes child-process usage, RSS is measured after the benchmark rather than at idle, and no soak test was run.
