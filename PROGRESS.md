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

## CI quality workflow

- Added a GitHub Actions quality workflow for pull requests to `develop` and `main`, pushes to `develop`, and manual runs. It uses read-only repository permissions, pinned Actions, PR-run concurrency cancellation, and no deployment or secrets.
- The workflow runs the local `npm run quality` definition: typecheck, tests, build, and package dry-run.
- `npm run quality` — PASS locally on Node.js v24.22.2 and npm 11.19.1; typecheck passed, 3 test files and 8 tests passed, build passed, and package dry-run included 33 files.
- GitHub Actions first run — FAIL on Node.js 22.12.0: the Vitest worker running `tests/database.test.ts` exited with SIGSEGV. The workflow now selects Node.js 24; see the successful updated run below.
- GitHub Actions updated run — PASS on Node.js v24.22.3 and npm 11.19.1; `npm ci` succeeded, 3 test files and 8 tests passed, build passed, and package dry-run included 33 files.
- Minimum-runtime compatibility — NOT VERIFIED on Node.js 22.12.0. The package engine range still starts at 22.12.0; the native SQLite test crash needs separate investigation before claiming that minimum is verified.
- Vercel integration — BLOCKED. The Tak source tree has no Vercel workflow or project configuration to remove. A Vercel deployment status appeared on PR #4, but listing repository webhooks returned HTTP 403, so the external integration could not be verified or disconnected from this environment.
