# Tak · Progress

This file is the factual evidence log, not a live work queue. Story status and blockers are maintained in [TODO.md](TODO.md); acceptance criteria and story closure requirements are in [docs/SPEC.md](docs/SPEC.md). Record actual commands and results, including failures and checks not run. Do not report a criterion as passing without evidence.

[Resume work](TODO.md#resume-here) · [Independent trial](#2026-12-29--rel-03-candidate-walkthrough) · [Latest release rehearsal](#2026-12-29--rel-04-local-rehearsal) · [Source promotion](#source-promotion-preview)

## Supplied Frame and Design review

The supplied baseline records a static review of the product documents and models. Its original review did not execute implementation, functional acceptance, a real agent capability probe or diagram compilation. Current build evidence is recorded below; see root [REVIEW.md](REVIEW.md) for review guidance and baseline context.

## Build evidence · IL-01

- Replaced the tracked prompt-conversion app, browser export, web framework configuration and dependency set with the supplied Tak documentation and a new Node.js/strict TypeScript package.
- Added pinned SQLite, schema validation and test dependencies. Dependency versions and install-script approvals are in the package manifest; no separate dependency-license inventory is retained.
- Added a checksum-checked SQLite migration runner, manual and test-only fake host adapters, Claude Code CLI capability inspection and an explicitly opt-in two-turn/resume receipt probe.
- Added a newline-delimited JSON Unix socket exposing only the read-only `hosts.list` operation. The socket is mode 0600 and requires a user-owned private parent directory.

### Verification record

| Check | Result | Evidence |
|---|---|---|
| Implementation branch | Pass | Runtime work is on `feature/il-01-runtime-bounds`; implementation and benchmark cleanup are separate commits (`b978262`, `317c600`), followed by evidence (`85d809d`). The branch now includes the CI workflow merged to `develop`. |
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

## IL-01 bounded runtime implementation

- Replaced synchronous host subprocess inspection with a `spawn`-based runner that enforces a deadline, `AbortSignal` cancellation, SIGTERM/SIGKILL escalation, combined stdout/stderr limits and structured error codes.
- Separated host availability, advertised capabilities and experimentally verified capabilities. Added a TTL discovery cache with concurrent request coalescing, invalidation and subscriber-aware cancellation; a live probe is still explicit and reports verified turn/resume receipts only after they are returned.
- Made host discovery and IPC handling asynchronous. The Unix socket now bounds frames, idle clients, handler time and active connections; disconnects cancel discovery, handler errors are explicit, and shutdown forces remaining sockets closed by a finite deadline and unlinks the socket.
- Focused test runs initially exposed incomplete async call sites and a shutdown leak for over-limit sockets; those were corrected before the final suite.

### Post-change verification

| Check | Result | Evidence |
|---|---|---|
| `npm run check` | Pass | Typecheck passed; 3 test files and 21 tests passed. |
| `npm run build` | Pass | Strict TypeScript build completed. |
| CLI smoke test | Pass | `node dist/src/main.js --help` and `node dist/src/main.js hosts`; missing Claude Code was reported unavailable with all real capabilities false. |
| `npm pack --dry-run` | Pass | Package dry-run completed with 34 files before the CI record was merged; the combined tree packages 35 files. |
| `npm run benchmark:ipc` | Pass | One isolated post-change, 1,000-request run on Linux 6.8.0-1070-azure / Node.js v24.22.2: p50/p95/p99 0.138/0.664/2.836 ms, event-loop delay p99 4.104 ms, throughput 3,802.8 requests/s, CPU 310,862 µs (user + system), RSS 101,842,944 bytes after workload. |
| `npm run quality` after CI merge | Pass | On Node.js v24.22.2: typecheck and all 21 tests passed, build passed, and package dry-run included 35 files. |

The post-change benchmark is not an apples-to-apples comparison with the baseline: the first request primes the new 30-second host-discovery cache, so most samples measure cached `hosts.list` over IPC; the baseline spawned the missing executable on every request. It is an observation, not an acceptance result. The sample is sequential, CPU excludes child-process usage, RSS is measured after the workload, and no soak test was run.

A separate benchmark invocation overlapped the TypeScript build and reported higher tail latency (p95 3.585 ms, p99 8.550 ms); it is excluded from the isolated measurement above because build contention affected the run.

The real Claude Code turn/resume acceptance remains blocked because `claude` is not installed in this environment. No live model request or native continuation claim was made during this runtime implementation.

## CI quality workflow

- Added a GitHub Actions quality workflow for pull requests to `develop` and `main`, pushes to `develop`, and manual runs. It uses read-only repository permissions, pinned Actions, PR-run concurrency cancellation, and no deployment or secrets.
- The workflow runs the local `npm run quality` definition: typecheck, tests, build, and package dry-run.
- `npm run quality` · PASS locally on Node.js v24.22.2 and npm 11.19.1; typecheck passed, 3 test files and 8 tests passed, build passed, and package dry-run included 33 files.
- GitHub Actions first run · FAIL on Node.js 22.12.0: the Vitest worker running `tests/database.test.ts` exited with SIGSEGV. The workflow then selected Node.js 24; see the successful updated run below.
- GitHub Actions updated run · PASS on Node.js v24.22.3 and npm 11.19.1; `npm ci` succeeded, 3 test files and 8 tests passed, build passed, and package dry-run included 33 files.
- Minimum-runtime compatibility · The former Node.js 22.12.0 minimum was incompatible: `npm exec --yes --package=node@22.12.0 -- npm run quality` failed because the native SQLite test worker exited with SIGSEGV; a direct in-memory SQLite open also segfaulted. On Node.js 22.20.0, `npm ci` passed (47 packages, 0 vulnerabilities) and `npm run quality` passed (3 test files, 21 tests, build and 35-file package dry-run). `npm run quality` also passed on Node.js 24.22.2. The package now requires Node.js >=22.20.0; GitHub Actions on PR #7 passed on Node.js 22.20.0 (17 seconds) and Node.js 24 (18 seconds): [run 49152161729](https://github.com/Y4NN777/tak/actions/runs/49152161729).
- Vercel integration · BLOCKED. The Tak source tree has no Vercel workflow or project configuration to remove. A Vercel deployment status appeared on PR #4, but listing repository webhooks returned HTTP 403, so the external integration could not be verified or disconnected from this environment.

## Earlier IL-01 host verification

- `node dist/src/main.js host probe claude --live` · BLOCKED, exit 1: `The \`claude\` executable was not found on PATH.` The probe stopped before sending a model request. Neither `claude` nor `codex` is installed in this environment. Native turn/resume capability therefore remains unverified; fake-host tests and advertised CLI capabilities do not satisfy this gate.

## Product efficiency and TOON research · 2026-12-13

- `npm run benchmark:ipc` · PASS on Linux 6.8.0-1070-azure / Node.js v24.22.2. The 1,000 sequential `hosts.list` samples took 267.129 ms; p50/p95/p99 were 0.161/0.548/1.977 ms, throughput 3,743.5 requests/s, event-loop delay p99 3.846 ms, process CPU 295,677 µs user plus 41,447 µs system, and RSS after workload 117,084,160 bytes.
- This is a local IPC observation, not a human-agent effectiveness baseline. Claude Code and Codex are absent, the request workload is sequential at concurrency 1, CPU excludes child-process usage, RSS is after the workload, and no real-host task, target-tokenizer or comprehension measurement was run.
- Reviewed the official [`@toon-format/toon` v4.4.0 package](https://github.com/toon-format/toon/tree/v4.4.0/packages/toon), its [MIT license](https://github.com/toon-format/toon/blob/v4.4.0/LICENSE), and the [TOON v4.4 specification](https://github.com/toon-format/spec/tree/v4.4.0). The tagged TypeScript source exposes `encode`/`decode` and streaming APIs. Upstream describes uniform records as its strongest case and cautions that nested/non-uniform data or some local models may favor JSON; those statements are upstream guidance, not Tak measurements.
- Documentation validation · `git diff --check` and `npm run quality` PASS; typecheck passed, 3 test files and 21 tests passed, build passed, and package dry-run included 38 files. No Markdown or LikeC4 compilation command is defined in package scripts, so rendered model validation was not run.
- No TOON dependency, encoder, or runtime integration was added. The package remains an IL-04 candidate pending local conformance, round-trip fidelity, recipient and target-tokenizer evaluation. No product acceptance, token-efficiency improvement or human-agent effectiveness claim is made.

## IL-01 / I1 · 2026-12-29, develop 4b236ba through 3257d5b

- Before 398a95c, the installed npm symlink returned 0 without help text. The isolated archive test failed at the help check. After the fix, help, parsed host reports and invalid-command rejection passed. Each install uses an explicit temporary prefix and manifest.
- Before ea67a52, both the benchmark and delayed client test failed with unexpected end of JSON input. Keeping the client open passed all nine socket tests including disconnect cancellation. On i5-13420H, Linux 6.17.9-76061709-generic, Node 24.21.0, npm run benchmark:ipc (1,000 sequential hosts.list, concurrency 1, 30 s cache) measured p50/95/99 0.200/0.997/2.462 ms, 2,163 req/s, loop p99 3.402 ms, user/system CPU 463525/68494 µs excluding children, RSS after workload 112173056 bytes. No soak or product comparison.
- Before 3257d5b the echo fixture passed as a resumed session and the second prompt disclosed the token. Both regression cases now pass. Clean npm ci followed by npm run quality passed (23 tests, typecheck, build, installed archive).
- On this machine claude and aclaude report Claude Code 2.1.358. Only aclaude reported a signed-in session in safe mode. Codex CLI 0.177.4 was detected separately, no Codex model calls. The previous missing-executable result concerned a different environment.

| I1 path | Observation |
|---|---|
| TAK_CLAUDE_BIN=aclaude node dist/src/main.js host probe claude | Detected. Help advertises print, JSON, tools and resume. Inspection alone reports no verified operations. |
| Same command with --live, authorized, 3257d5b | PASS. Two tool-disabled requests in a temporary directory. First receipt matched, second recalled the random marker without it in the prompt and matched the session. Verified submitTurn, resume and nativeInference for this run. |
| TAK_CLAUDE_BIN=tak-missing-binary node dist/src/main.js host probe claude | Simulated absence, unavailable. Manual handoff remains available. Fake receipts are test-only. |
| Observation, context read/replacement, interception, stop, idempotent submit | Unverified. Neither automatic policy dispatch (S4.2) nor release readiness is inferred. |

## IL-02 · 2026-12-29, 2af8bcd through the correction classifier

- Red observations: the initial store, mission, knowledge and discovery suites could not import their missing modules. Scoped exception and conflict tests failed against the candidate-only implementation. During development identical rule payloads with a different SQLite field order triggered STALE_APPROVAL. Binding explicit ordered fields fixed it. The strategy and possible-obsolescence tests failed on the missing classifier and an unrecognized paraphrase respectively.
- npm run build and node_modules/.bin/vitest run tests/{mission,rules,discovery,store}.test.ts passed (12 tests). SQLite rollback and replay, original vs edited goal, attribution, criterion identity, stale writes and rejected approvals were checked. Named parse exception, revocation, conflicting sources and changed strategies exercised the reference mandate.
- S1.6/S6.4 fixture: one project rule confirmation, zero restatements on reopening the database for another mission, zero matching rules in the other project and for another owner. Profile promotion and altered approvals were denied. Separate examples remained candidates. S6.5 held a response while writing, deferred excess work, observed cancellation and timeout, and rejected results after local and cross-mission changes.
- Local deterministic discovery covers reference API wording plus verbatim proposals, not arbitrary language understanding. No remote inference, host execution, performance improvement or S4.2 claim. Discovery has one in-flight slot per controller and no pending queue.

## IL-03 and first local use · 2026-12-29

Linux and Node as in the December 29 IL-01 entry. Changes f6ffcd8 through 24ffc78. Earlier red checks included missing control and local-store modules, exposed restricted source text in the initial view, missing forget operation, unknown mission and capture commands, rejected authorized IPC reads, and missing interactive grant validation. A two-connection WAL fixture subsequently reproduced a mixed snapshot during revocation. The fix in 2c0e774 keeps reads in one short transaction.

| Check | Observed result |
|---|---|
| npm ci, npm run quality at 24ffc78 | PASS. Typecheck, 41 tests in nine files, strict build, pack, isolated install, CLI and non-interactive denial checks. No dedicated lint script. |
| I2/I3, tests/control.test.ts, tests/ipc.test.ts, tests/local.test.ts | PASS. State, unknown evidence, assistance suppression, stale denial, host scope, interactive-only mutation boundary, cross-project isolation. No active host cancellation claimed. |
| I4/S3.3, tests/control.test.ts | PASS. Synthetic restricted content reduced to a marker, no transmission, unauthorized deletion rejected, source content and derived decisions absent after removal. Local deletion excludes independent copies and external history. |
| Installed package at 24ffc78, synthetic operator terminal and live local socket | PASS. Confirmed a synthetic goal, issued an interactive status grant, checked active, paused, resumed, disabled, enabled and cancelled states through the socket. Only head/state/enabled returned. SIGTERM removed socket and credential. No host model involved. |
| git diff --check against develop | PASS. No Mermaid/LikeC4, remote inference, one-hour soak or release checks run. |

### First use on Tak (local operator, not a simulated host receipt)

At 3ae7ab0, installed a packed archive into an isolated prefix, shared one private TAK_HOME across processes and ran from the Tak checkout. The user explicitly confirmed a mission-only mandate to prepare IL-04 without implementing it. The operator relayed that decision through the terminal. The mission and source content stay outside Git.

1. Used mission create, link, propose and confirm. Captured the approved JSON choice, ran local discovery, edited the verbatim candidate into a structured mission rule and used decide. No automatic import of contributor guidance or broader rule.
2. Saved an inspection at head 8. In a new CLI process linked a second local session, inspected head 9 and compared original request, versions, active mandate, sources, rules and instruction with strict deep equality. PASS. Intent revision 2 retained three constraints, two criteria and one mission-only JSON decision. The TOON choice remains deferred. Reinstalled the 24ffc78 archive and compared inspection output byte-for-byte. PASS.
3. From a different project directory with the same store, mission list returned an empty array and inspect returned UNAUTHORIZED with no stdout. PASS.

Interaction: one explicit user mandate decision, two separate CLI confirmations, one candidate edit and zero restatements during the second session. Information: no missing obligations in the comparison. Execution: two externally checked outcomes, one warm local inspect process took 216 ms wall time. Tak correctly still reports unknown criterion evidence pending IL-06. Session labels are local links, not a second native agent integration. No Tak inference model calls for this mission. No paired native run, target-tokenizer counts or efficiency gain inferred. IL-04 remains unimplemented.

## Pre-Landing Review · PR #11 at 4dfa57c, 2026-12-29

EDGE-CASE AUDIT (inline): five confirmed functional defects, all fixed in separate passing commits. Gate edits were checked against the original source and focused failing cases before each correction.

| Original location | Reproduction and correction | Evidence |
|---|---|---|
| src/domain/rules.ts:45 | Whole-mission view lost parse and login exceptions. Preserve both and check overlapping subjects for conflicts. | d209c2b, rules + discovery |
| src/application/missions.ts:51 | Cancelling the originating mission prevented project rule revocation. Permit revocation while keeping the mission terminal. | 0244061, control + rules |
| src/application/missions.ts:75 | An intermediate draft dropping a criterion made its active ID invalid on restore. Consult active and draft IDs. | 307ae02, mission |
| src/application/control.ts:27 | A new dependent decision could be removed after a stale preview. Recheck the reviewed set and revisions inside the write transaction. | 62ce15d, control |
| src/application/discovery.ts:15 | Three negative API instructions and one compound exception were misread. Match complete supported phrases and keep ambiguous content verbatim. | 0cb6179, discovery |

At 0cb6179, npm run quality passed (49 tests, strict build, installed package) and npm run benchmark:ipc completed 1,000 requests. No live model calls repeated. The local classifier remains deliberately limited. No independent external model review.

## IL-04 local context preview · 2026-12-29

PR #11 merged as d727b20 with history preserved. GitHub Actions passed on Node 22.20.0 and 24 on [1ccef3f](https://github.com/Y4NN777/tak/actions/runs/52418453642) and [develop](https://github.com/Y4NN777/tak/actions/runs/52418574780). The merged package retained the existing mission snapshot and passed the operator and grant exercise.

- c1ed08a: the context suite first failed to load the missing module. The focused context, control, rule and discovery suites then passed. The local view carries current criteria and rule provenance. No artifact observation is invented.
- abc4448: missing prepareLocal, then three passing tests. The UTF-8 boundary fixture keeps all twelve named exceptions, removes optional confirmation dates first, and rejects a one-byte shortfall.
- 6ea9cf0: the new CLI command initially returned STALE_REVISION. Four focused tests then passed. npm run quality passed (53 tests, typecheck, build, installed package). A read-only preview of the existing local mission at head 9 retained intent revision 2 and the mission JSON rule. The required payload was 1,384 bytes, 1,489 including confirmation dates. A ten-byte limit returned INSUFFICIENT_CONTEXT and empty stdout.
- This is local JSON preparation only. No host delivery, remote inference, durable context receipt, Markdown or TOON selection, target-tokenizer measurement or paired real-host evaluation was performed. No S3.5–S3.7 or overall IL-04 completion claim.

## IL-04 completion · 2026-12-29

[PR #12](https://github.com/Y4NN777/tak/pull/12) extends the preview above. Linux, Node 24.21.0, npm 11.19.0. Ran npm ci, then npm run quality (71 tests), then npm run quality again at e8a10fe (72 tests in 15 files, typecheck, build and installed package smoke passed). Each code change also passed npm run build and its focused Vitest suite.

- S3.1, S3.2, S3.4 · tests/context.test.ts and tests/preparation.test.ts. The progress fixture initially failed schema validation. 5ecde50 uses the latest accessible report and withholds restricted progress without substituting older text. 37a96f1 adds deterministic instructions and mandatory-first byte and token budgets. Scope and exception fixtures cover session changes, conflicting rules, provenance and incomplete budgets. Observations remain unverified.
- S3.5 · the formats and selection tests initially failed to load their missing modules. Before pinning 19c9614 and 32a7414, evaluated @toon-format/toon 4.4.0 against the [v4.4.0 fixtures](https://github.com/toon-format/spec/tree/d09c3d33e37389345a74bd96981eb96dd9be6c5e/tests/fixtures) in isolation. Applied fixture options and compared expected errors or JSON-normalized outputs. 160 encode and 404 decode cases passed. js-tiktoken 1.0.21 o200k_base counted JSON/TOON at 209/143 tokens for twelve uniform records and 27/38 for mixed nested data. Both round-tripped. Reviewed MIT licenses for both packages and base64-js 1.5.1. This tokenizer applies only to profiles that specify it.
- S3.6 · 0afcac5, 25f35ed, 3701512 and 1120c49. Preparation and provider fixtures started with missing operations or modules and CLI INVALID_INPUT. Tested exact revision, restart, wrong recipient, stale intent, removal, timeout, bounded output, unknown receipt and refused replay. 95951c0 exercised the approved send path with a loopback server and synthetic data. It received the exact reviewed input without restricted text. An extra authorization field invalidated the proposal despite successful transport. No commercial HTTP provider integration or automatic native delegation tested.
- Installed npm pack output in an isolated prefix, copied the earlier private trial and ran mission prepare with a local profile (8192 bytes, 4096 o200k_base tokens), then mission record in a fresh process. Byte-identical records at head 9, intent revision 2, current, not-sent. JSON 556, Markdown 735, TOON 549 tokens. Selected TOON (1590 bytes). No mission data sent.

### S3.7 matched trials

The initial tests lacked the tasks module. At c668e97, ran `TAK_CLAUDE_BIN=aclaude npm run benchmark:effectiveness -- --live-eight` once with explicit approval. Repeating this command requires fresh authorization and may incur charges. Claude Code 2.1.358, claude-sonnet-5-6, low effort, no tools, 90 seconds per run, temporary empty working directory. See benchmarks/tasks.ts for matched goals, exceptions, progress and exact checks. Forced each experimental rendering of the same canonical data independently of production selection. Reversed order for task two.

All eight passed in one turn each. Zero retries, extra human turns, rework, incomplete or abandoned runs and zero Tak model tokens. Input total includes uncached input, cache reads and writes across the host request. USD is host-reported cost. Preparation excludes fixture setup. Host time includes process startup.

| Task | Format | Prep ms | Host ms | Uncached | Read | Write | Input total | Output | USD |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| signatures | native | 0.00 | 2666.1 | 2 | 1558 | 3467 | 5027 | 4 | 0.0140678 |
| signatures | json | 5.15 | 3237.5 | 2 | 3090 | 2520 | 5612 | 39 | 0.0107830 |
| signatures | markdown | 1.17 | 2509.0 | 2 | 3090 | 2689 | 5781 | 4 | 0.0111090 |
| signatures | toon | 5.33 | 2683.3 | 2 | 3090 | 2502 | 5594 | 36 | 0.0106810 |
| recovery | toon | 2.61 | 3197.5 | 2 | 3090 | 2525 | 5617 | 62 | 0.0110330 |
| recovery | markdown | 1.15 | 2794.3 | 2 | 3090 | 2711 | 5803 | 5 | 0.0112070 |
| recovery | json | 1.70 | 3136.3 | 2 | 3090 | 2542 | 5634 | 5 | 0.0105310 |
| recovery | native | 0.00 | 2645.7 | 2 | 3090 | 1948 | 5040 | 5 | 0.0081550 |

Native used fewer input tokens on both tasks. Two small comprehension tasks, one observation per cell and variable cache reuse cannot establish a general improvement in coding productivity, cost or latency. The native-json envelope was checked locally for fidelity only.

### Pre-Landing Review and EDGE-CASE AUDIT (inline)

Reviewed c668e97 in-host. Gate edits after four reproduced failures, each retained as a passing regression in its fix. No independent external review.

| Before correction | Observed failure | Fix |
|---|---|---|
| control.ts L30 | A new dependent copy created after review did not invalidate removal consent. | 9d93837 binds all affected copies to approval. |
| contexts.ts L69 | A stored receipt with the wrong digest still appeared delivered. | a48fdf3 checks receipt identity and timestamp presence. |
| selection.ts L51 | A TOON-only profile accepted a costlier mixed payload. | 16a2a9b compares against canonical JSON. |
| formats.ts L10 | 150,000 short code spans caused INVALID_REPRESENTATION below the byte limit. | e8a10fe measures the longest fence iteratively. |

## IL-05 observations and alignment · 2026-12-29

[PR #13](https://github.com/Y4NN777/tak/pull/13) from develop 369f40b. Linux, Node 24.21.0 and npm 11.19.0. Each code commit passed npm run build and focused Vitest checks. Added two forward migrations. The existing Apache-2.0 TypeScript 5.9.3 pin now ships for on-demand parsing.

- S2.1 and S2.2 · 219d8a6 and b0b7696. tests/artifact.test.ts first lacked the parser, then tests/observed.test.ts lacked the report operation. The initial scenario reused the pre-confirmation revision. Corrected the fixture to check both historical and current results. The confirmed preservation rule flags a public signature change with source and observation IDs. Body-only changes, candidates and current named exceptions do not trigger that warning. The proposal keeps the goal, constraints and criteria and limits restoration to the affected function.
- S2.3 · fc74569, 6d15bd9 and 9146541. Observed a missing normalizer, undefined append and CLI INVALID_INPUT before implementation. tests/observations.test.ts and tests/observed.test.ts cover origin, late events, collisions, restart, mission isolation, unknown identity, missing actions and scoped reports. A Claude result fixture used the existing adapter schema. No external model calls, native action feed or interception. The CLI imports operator-supplied evidence. Comparisons are syntactic and limited to named explicitly typed TypeScript function exports. Without a linked context, rule identity is captured at receipt.
- S2.4 · 298ee35. The source validator initially rejected evidence. The new test exercises two correction sources with examples, duplicate detection, rejection, explicit project confirmation and another project. Existing discovery and rules suites cover conflict and supersession. No automatic rule activation.

### Pre-Landing Review and EDGE-CASE AUDIT (inline)

Reviewed 9146541 against develop. Gate edits for five reproduced findings, with one passing regression commit per correction. No external reviewer or model used.

| Location before review | Failure observed | Correction |
|---|---|---|
| artifact.ts L39 | Renaming a positional parameter triggered drift. | c4a7a72 normalizes names and treats unresolved replacements conservatively. |
| alignment.ts L9 | Receiving 2 and 3 hid the missing first event. | 4bf7514 checks the sequence prefix and handles late arrival. |
| alignment.ts L15 | One named action covered an additional export. | 5e39385 limits attribution to one matching change. |
| alignment.ts L32 | A later project rule retroactively flagged an earlier observation in another mission. | 1ff9c52 compares rule identities and revisions. |
| observations.ts L17 | The wildcard selector passed as a concrete action. | 04ef41b validates a single identifier. |

### Verification and use on Tak

- npm ci passed. Under local disk load, npm run quality first hit the five-second limit in observed and preparation tests. A focused rerun with a longer diagnostic timeout exposed the multi-edit assertion before its fix. At 04ef41b, `TMPDIR=/dev/shm npm run quality` passed with unchanged test timeouts, 85 tests in 18 files, typecheck, compilation and installed package smoke. No separate lint script.
- Installed the npm pack archive in an isolated prefix. In a temporary fixture, used mission create, propose, confirm, link, capture, discover, decide, observe and align in separate CLI processes. No active rule before confirmation. A changed signature produced an observed warning and missing-action gap, the later matching event cleared that gap and interception remained false. The internal change produced no warning.
- Used the earlier installed CLI to confirm a separate authorized IL-05 mission, link a session, capture progress at 9146541 and prepare a local context. The new CLI migrated the state and returned the identical context. Imported the actual src/domain/rules.ts snapshots at 369f40b and 298ee35 twice, yielding one observation. The report correctly exposed missing-action and partial-api. This trial had no API preservation rule and cannot demonstrate a positive drift finding. No global rule was added.

## IL-06 proof-driven verification · 2026-12-29

[PR #14](https://github.com/Y4NN777/tak/pull/14) from develop cad6798. Each code commit passed TypeScript compilation and focused Vitest checks, including incremental builds. Added migration 007 without changing previous migrations or dependencies.

- S5.1 · 44992a0 and 99d6a35. tests/verdicts.test.ts first lacked the domain module. tests/verification.test.ts initially lacked judge. The operator can use a named Vitest file or an explicitly human method. Unsupported labels stay unknown. Rejected wrong-method, denied and stale judgments.
- S5.2–S5.3 · 481ea96, feaaa88, 9d6cb83 and d1daa09. The new identity, check and verification tests first failed on missing modules. Exercised dirty and added files, missing inputs, edits during review and execution, prior mandates, current contradictions and restart. The real Vitest 5.1.2 runner on three isolated files returned pass/all-passed (exit 0), fail/assertion (exit 1) and unavailable/missing-dependency (exit 1) after review. No host assertion is imported as proof.
- S5.4 · 4529af9. The closure fixture first lacked complete. Two passing checks, one failure, one missing judgment and a positive agent message could not close the mission. Fresh evidence after correction and an authorized judgment enabled closure. A changed input invalidated the reviewed fingerprint. A later edit made the stored receipt historical.
- S5.5 · 9c632eb and 96b2c1e. Status initially ignored verified results and CLI evidence returned INVALID_INPUT. The context now preserves satisfied criteria and distinguishes fixes from missing checks, judgments and contested results. Noninteractive checks and judgments are denied.

### Pre-Landing Review and EDGE-CASE AUDIT (inline)

Reviewed 96b2c1e against develop. Gate edits for three reproduced findings, each with a regression in its own fix. No independent external model review.

| Location before review | Observed failure | Fix |
|---|---|---|
| domain/verification.ts L12 | Pass followed by unavailable still yielded satisfied. | 461a7b4 withdraws stale success without hiding contradictory outcomes. |
| application/verification.ts L88 | A second SQLite connection committed completion during a rerun. | 789e62e reserves an unavailable result before execution, releases the transaction and finalizes the same record. |
| adapters/check.ts L23 | An import failure with zero tests lost its dependency category. | bc61d96 recognizes missing modules and rejects contradictory pending or snapshot coverage. |

### Verification with Tak

At d1daa09 on Linux, Node 24.21.0 and npm 11.19.0, npm ci and `TMPDIR=/dev/shm npm run quality` passed (99 tests in 22 files, typecheck, build and installed package smoke). No separate lint script.

Confirmed a dedicated local mission using the previous CLI. Installed the new npm pack archive in an isolated prefix. The operator approved the local Vitest checks for tests/verdicts.test.ts, tests/identity.test.ts and tests/verification.test.ts. Each exited 0. Scope included src, tests, migrations, both package manifests and tsconfig.json. The installed CLI moved from 0/3 to 3/3, accepted the current fingerprint and returned the same verified completion after restart. This receipt covers those checks only. PR review and CI are separate.

The reference path assumes trusted local project code, a trusted operator and explicit scope. Hashes sample files before and after execution and on assessment. They cannot freeze the filesystem, attest undeclared inputs or establish remote CI identity. No automatic continuation or live host calls.

## IL-07 bounded continuation and stop · 2026-12-29

[PR #15](https://github.com/Y4NN777/tak/pull/15) from develop 56f7660. Each code commit passed TypeScript compilation and focused Vitest checks. The existing mission JSON stores optional grants and attempts without a migration.

- S4.1 · a48c79a. tests/continuation.test.ts initially lacked propose. With the internal check passing and the regression failing, the proposal selected correction, retained the verified criterion, named the remaining target and preserved constraints. Old revisions and nonterminal triggers were rejected.
- S4.2–S4.3 · 57d8113, 8950aab and 268cd37. Initial controller and adapter imports failed and the CLI returned INVALID_INPUT before wiring. Covered edited assisted approval, refusal, loss of capabilities, manual handoff, two SQLite connections and duplicate stop after reopening. Host starts are serialized with state changes after a durable reservation. Transactions never await the host.
- S7.1–S7.3 · f6f076a, 1f01320 and 2712242. Missing authorize and a third equivalent dispatch were reproduced before implementing the limits. A two-turn fixture refused a third turn, then accepted a reviewed extension without resetting usage. Changed failing input broke repetition. A request for external writes and a stale approval produced no send, leaving an in-scope alternative.
- S7.4 and S6.3 · bce1913 and 7a570d9. Status originally returned unverified for both stop fixtures. Tests now distinguish requested, confirmed and unsupported interruption. A pause between reservation and launch prevented submission without spending a slot. The in-flight result retained its original revision after a new constraint was confirmed.

### Pre-Landing Review and EDGE-CASE AUDIT (inline)

Reviewed 268cd37 against develop. Gate edits for six reproduced defects, each with a separate passing regression commit. In-host review with no external reviewer.

| Before correction | Reproduction | Fix |
|---|---|---|
| controller.ts L54 | Completion succeeded while a turn was unknown. | b9064f2 gates completion and requests reconciliation. |
| controller.ts L87 | An unrelated result in the same session consumed an automatic turn. | 2b983d6 binds the grant to its initial stop and returned event chain. |
| controller.ts L147 | A known response could be attributed to a later mandate. | e90d952 checks session, revision and response digest and retains attempt lineage. |
| controller.ts L100 | Capability loss returned a stale manual prompt after pause. | 468379d revalidates the proposal. |
| controller.ts L141 | An earlier terminal event was accepted as a new receipt. | 22d9517 keeps that outcome unknown. |
| hosts/continuation.ts L29 | Claude parsed the prompt as a tool list. | 74ed2b7 separates the prompt with a double dash. |

### Installed CLI and real host evidence

Linux, Node 24.21.0, npm 11.19.0. Baseline 99 tests. Ran npm ci, `TMPDIR=/dev/shm npm run quality`, npm pack and isolated installation. After the last regression fixture, quality passed at 2712242 with 116 tests in 25 files, typecheck, compilation and installed CLI smoke. No separate lint command. The dedicated Tak mission used the IL-06 CLI for confirmation and the new CLI to check tests/continuation.test.ts, tests/dispatch.test.ts and tests/handoff.test.ts. Edits invalidated the earlier receipt. Rerunning the three checks restored 3/3 and verified completion after restart.

Executed the following separate synthetic exercise using the installed 74ed2b7 CLI. A temporary project contained two synthetic Vitest files. An internal check passed and a regression assertion failed. No repository source was provided to the model. The operator authorized four attempts via aclaude, then extended the total to five. Claude Code 2.1.358, safe print mode, tools disabled. All five attempts counted, including two unsuccessful seed launches. The first returned exit 1 without a retained diagnostic. The second explained the variadic tool argument issue.

1. The third launch established a fresh session with a random marker. Linked it, imported the successful result and checked that the continuation prompt omitted the marker.
2. Approved one automatic continuation with repetition limit three. Feeding the stop to `tk mission react` resumed the same session with no interactive prompt. The matching result contained the marker and status showed 1/1 and budget-exhausted.
3. Returned to assisted mode, imported the response, inspected the numbered-steps edit and approved `tk mission continue` once. The fifth launch returned the marker again. All three successful responses shared the same session and had distinct event UUIDs.

This demonstrates bounded tool-free continuation on an operator-fed result. No background event subscription, arbitrary tool execution, cost accounting or immediate Claude interruption was demonstrated. Cancellation confirmation used the controlled interruptible fixture. Uncertain outcomes remain blocked for IL-08. The synthetic regression remained intentionally failing.

## IL-08 interruption and reconciliation · 2026-12-29

Linux, Node 24.21.0, npm 11.19.0, [77265e9](https://github.com/Y4NN777/tak/commit/77265e9). Ran focused Vitest files, incremental builds and `TMPDIR=/dev/shm npm run quality` (121 tests, typecheck, build, package smoke). Packed and installed separately. Tak checked interruption, reconciliation and restart with Vitest, verified 3/3 after reopening.

- S8.1 and S8.3 passed locally. Reopened partial evidence with a removed test file. Both session options retained the API constraint and remaining criterion. Pause withheld the handoff. Native capability was simulated here, real resume evidence is under IL-07.
- S8.2 passed locally. Child process exit 23 immediately before and after a counter write left 0 and 1 effects respectively. Both reserved slots stayed spent across restart. Confirmed inspection reconciled a separate unknown outcome. Operator testimony is trusted, no remote receipt query.
- Initial failures showed missing checkpoint metadata and absent reconcile/restart interfaces. Review reproduced a check starting during uncertainty. Blocked it, covered late receipts and updated the older completion fixture after the full suite failed on its now forbidden check. It still exercises every criterion satisfied with closure denied.

## IL-09 selective recovery · 2026-12-29

Linux, Node 24.21.0, npm 11.19.0, [6eabc6c](https://github.com/Y4NN777/tak/commit/6eabc6c). Local SQLite, controlled turn and verification fixtures. Incremental builds and targeted Vitest runs for each change. Initial failures covered missing timeline, invalidation, selection and recording APIs.

- S9.1 and S9.5 passed in checkpoints and recovery. Inspected versions, observation and prompt references, pass and fail records. A single effect remained at one after inspection and reconstruction. The spent automatic slot remained charged.
- S9.2 passed in invalidation. Rejected a positive check and denied approval, then linked a current negative check to an explicit retirement while preserving history. Human attribution is required. Progress filtering recognizes normalized literal repetitions, not arbitrary paraphrases.
- S9.3 and S9.4 passed in recovery. New constraint and changed file survived. Current evidence was reassessed. Missing dependency, correction and reconstruction produced distinct explanations. Rejected an artifact change during approval. The context revision stores lineage and a digest, no host snapshot.
- Review reproduced stale default selection and repetition of retired guidance in a new progress note. Both regression tests passed after correction.
- A first full run during diagram rendering exceeded the preparation test timeout. With the original thresholds, `TMPDIR=/dev/shm taskset -c 0-3 npm run quality` passed 128 tests, compilation, typecheck and installed CLI smoke. The isolated package verified 3/3 Tak checks (checkpoints, invalidation, recovery) and its persisted completion.

## IL-10 Linux package and release checks · 2026-12-29

Reference revision [877f5fe](https://github.com/Y4NN777/tak/commit/877f5fe), Linux x64, Node 24.21.0, npm 11.19.0. Scope is the operator-fed, tool-free Claude Code path with local Vitest verification. No npm publication, autonomous workspace editing, background listener, remote rollback, native interrupt guarantee or performance target.

### Real host and negative controls

With explicit permission, ran six requests through aclaude (Claude Code 2.1.358). Synthetic temporary directories, no tools or private repository material, isolated TAK_HOME, separate CLI processes. No retries or abandoned calls. Only synthetic goal data and decisions reached the model. Review decisions were relayed through a terminal. Use the README expiry exercise and these steps to reproduce with separate authorization.

1. Installed the 2aa87d0 package, created the fixture mandate and confirmed the project decision “Internal refactoring allowed in this project” through capture, discover and decide. Contract passed and boundary failed. Invalidated assumption 0 with the negative check and ran the checks again at revision 3. Inspected recovery. Removed the temporary dependency link before any host call.
2. Compared the plain goal, constraints, rule, progress and criterion conditions against the compact JSON context from restart new. Two fresh safe print sessions, sonnet low effort, one request per arm, 95 second cap, same tool permissions. Both returned GT on the first attempt. Native input including caches 5,119 tokens, output 38, 4.40 s wall, USD 0.008801. JSON input 5,669, output 54, 3.82 s, USD 0.011161. Model claude-sonnet-5-6. No extra steering, no rework and no Tak inference calls in the pair. One operator-applied comparison change per arm, identical contract and boundary checks, each went from 1/2 to 2/2. Native check collection initially failed to parse console output, then succeeded with the JSON reporter writing a file. Historical matched format trials are under IL-04 S3.7. No general improvement inferred.
3. Linked the JSON session and supplied its terminal result. Inspected restart native and next, approved one automatic turn, then submitted the stop via react. Same session, GT, budget 1/1, duplicate rejected. Returned to assisted mode and reviewed the steps edit before one dispatch. Three distinct events in one session. The response gave correct numbered advice, conflicting with the fixture's two-letter-only wording. Applied the strict comparison locally, repeated both checks, completed and reopened. Receipt 05590b9b-2ba5-45d2-9314-50c978d8d28b.
4. Review also reproduced accidental discovery of the deliberately failing test. Packaged both test files as .in templates and made numbered replies an explicit exception. Installed 285cd84 (archive SHA-256 45d672614ba478733f12d1296058407785f4719f1da150ee7313053ea043b958). Repeated the setup and JSON seed in a separate directory. Request five returned GT (5,673 input, 58 output, 4.28 s, USD 0.011217). Verified zero attempts before approval and one after. Request six resumed that session and supplied numbered instructions including the correct code `return expiry > now;` without the shorthand GT. The model response is advice. Only local checks established correctness. Confirmed 2/2 after reopen, receipt 37330ae9-9980-42a6-93d9-8b57630d9ac6. Both Tak runs ended with artifact digest prefixes 4e6dd8ccaa16 and 47c4f580bd1e. Usage metrics for the separate continuation probes are not retained by the turn adapter.

### Acceptance evidence

Each row uses the reference revision above unless a host run is identified. Fixture references are Vitest file stems under tests, run with `npm test`. The two historical revisions differ in fixture wording and template packaging. The dispatch and host adapter paths are unchanged. The final restart guard also withholds context during mandate review. Live checks use the procedure above. Missing host support is tested with controlled fixtures.

| ID | Result | Evidence and scope |
|---|---|---|
| S1.1 | pass | mission, original and edited goals |
| S1.2 | pass | rules and context, conflicting decisions block composition |
| S1.3 | pass | mission, unauthorized edits and confirmation |
| S1.4 | pass | discovery, explicit instructions versus imported examples |
| S1.5 | pass | discovery and rules, duplicates, exceptions and conflicts |
| S1.6 | pass | rules, reuse across sessions and project isolation |
| S2.1 | pass | artifact and observed, TypeScript public surface |
| S2.2 | pass | observed, scoped restoration with internal work preserved |
| S2.3 | pass | observed, hidden action and late coverage |
| S2.4 | pass | observed, correction examples and confirmed scope |
| S3.1 | pass | context, current observation and active decisions |
| S3.2 | pass | context, exact byte budget and exceptions |
| S3.3 | pass | control and provider, restricted inputs withheld |
| S3.4 | pass | context and rules, scoped confirmed decisions |
| S3.5 | pass | selection and formats, measured tokenizer or fallback |
| S3.6 | pass | formats and preparation, round trips, damage and unknown receipt |
| S3.7 | pass | live pair above, effectiveness and IL-04 matched trials |
| S4.1 | pass | continuation, target and current progress |
| S4.2 | pass | live steps 3–4 and dispatch, automatic, edit, approval and deduplication |
| S4.3 | pass | handoff and live session continuation |
| S5.1 | pass | verdicts and verification, explicit judgment |
| S5.2 | pass | check, identity and verification, attributed file evidence |
| S5.3 | pass | verification and verdicts, stale and contested results |
| S5.4 | pass | verification and both reopened live receipts |
| S5.5 | pass | continuation and verification, correction versus missing evidence |
| S6.1 | pass | mission and rules, exceptions and version history |
| S6.2 | pass | mission, strategy versus intent |
| S6.3 | pass | dispatch and verification, changes during work |
| S6.4 | pass | rules, exact scope and revocation |
| S6.5 | pass | discovery, saturation, cancellation, deadline and stale result |
| S7.1 | pass | dispatch, two-turn cap and extension, live one-turn cap |
| S7.2 | pass | dispatch, repeated failure and changed input |
| S7.3 | pass | dispatch, denied expansion and stale approval |
| S7.4 | pass | dispatch, interruptible fixture and unsupported stop |
| S8.1 | pass | restart, missing file and partial work |
| S8.2 | pass | interruption and reconciliation, process exits and inspection |
| S8.3 | pass | restart, live new context and native resume |
| S9.1 | pass | checkpoints, read-only history and gaps |
| S9.2 | pass | invalidation and live negative check |
| S9.3 | pass | recovery, current decision and artifact identity |
| S9.4 | pass | recovery, dependency versus invalid assumption |
| S9.5 | pass | checkpoints and recovery, unchanged counter |
| I1 | pass | doctor, hosts and live session receipts |
| I2 | pass | control, disable and re-enable |
| I3 | pass | control and ipc, state and pause |
| I4 | pass | control and preparation, source and derivative deletion within Tak only |

### Build and review

- The first focused tests failed on missing doctor, fixture and diagram script. The fixture review reproduced unintended discovery and conflicting response requirements as described above. A final review reproduced a restart preview while a material mandate change awaited approval. The new regression test in restart now withholds that handoff.
- `TAK_DIAGRAM_TOOLS=<isolated-prefix> bash scripts/diagrams.sh` with Google Chrome rendered 12 SVGs. LikeC4 1.62.0 validated all three sources and built the site, with a Vite chunk-size warning. Mermaid CLI 12.2.0 rendered six diagrams in each design document. No model changes were needed.
- The first quality process ended with exit 143 after 133 passing tests and package output. A complete rerun returned 0. After the final restart fix, ran targeted restart, control and dispatch tests (20 passed).
- Final `TMPDIR=/dev/shm taskset -c 0-3 npm run quality` passed with typecheck, 134 tests in 34 files, build and clean installed package smoke. The isolated CLI verified doctor, expiry and release via Tak and persisted 3/3 after restarting. These checks cover source, scripts, templates, tests, dependencies and migrations. The host runs remain attributed to the revisions above. The updated guard was tested locally without further paid calls.

## Cross-lot acceptance review · 2026-12-29

Reviewed [bdacf18](https://github.com/Y4NN777/tak/commit/bdacf18) against SPEC, DESIGN, ARCHITECTURE and the installed CLI instructions. The table below records the failing regression before each correction. Locations refer to the review baseline except the parser diagnostic introduced during this review. Tests are under tests with the suffix .test.ts. Each fix passed an incremental TypeScript build and targeted Vitest run.

| Gate | Location | Reproduction and observed result | Regression | Fix |
|---|---|---|---|---|
| S1.3, I3 | application/knowledge.ts:38 | A material draft still produced a new packet using the old mandate. | preparation | 99bd737 |
| S8.2 | application/context.ts:27 | A previously prepared packet stayed current after a lost turn receipt. | reconciliation | c76b160 |
| S7.2 | domain/turn.ts:39 | Two inspected failures left the retry reason empty. | reconciliation | 19fa859 |
| S5.2 | application/observations.ts:68 | An error flag contradicted a known success and consumed its event ID. | dispatch | 6a5141b |
| I1 | hosts/claude-code.ts:428 | Identical first and second event receipts certified resume. | hosts | 598ab59 |
| S5.4, S9.3 | application/verification.ts:63, application/recovery.ts:83 | A missing runner followed by a pass cited the unavailable attempt as positive proof. | verification, recovery | 6dba491 |
| S2.1 | adapters/artifact.ts:42 | A wider implementation behind unchanged overloads triggered a public API warning. | artifact | 0016d6d |
| S7.2, S4.3 | application/controller.ts:157 | Losing native support at the retry limit returned another manual retry instruction. | dispatch | b2f765c |
| I1 | hosts/claude-code.ts:388 | An unusable first session still reached the second probe. The probe now uses the dispatch adapter's terminal schema. | hosts | 377e493 |
| I4 | 377e493 hosts/claude-code.ts:25 | Malformed host output appeared in a JSON error. The parser now reports only the operation and error category. | hosts | c58216c |
| I3, S7.4 | application/controller.ts:209 | An unsolicited host cancellation left automatic dispatch advertised without a possible successor. | dispatch | bd05d40 |

The second Codex review flagged the probe mismatch and suggested checking grants after a failed inspection. Inspection already clears the grant. The separate cancellation path reproduced the stale grant. A tool-free Claude review of synthetic state transitions suggested checking changed artifacts and duplicate resolutions at the retry limit. These checks use verification, dispatch and reconciliation fixtures. No model response was used as proof.

### Recheck of the 46 acceptance entries

Use the [IL-10 evidence table](#acceptance-evidence) above for individual test file names. The following groups trace that same set to the exercised implementation at [bd05d40](https://github.com/Y4NN777/tak/commit/bd05d40). Fixture checks are local unless labeled live. The host is Claude Code 2.1.358 on Linux x64 with Node 24.21.0 and npm 11.19.0.

| Entries | Implementation under src | Evidence and limits |
|---|---|---|
| S1.1–S1.6 | application/missions, knowledge, discovery and domain/rules | Original request, draft and confirmed views, conflicts, sources and reuse. Local interpretation recognizes the reference vocabulary. |
| S2.1–S2.4 | adapters/artifact and application/alignment, observations | TypeScript function signatures, scope of correction, partial observations, example retention. No interception claim. |
| S3.1–S3.7 | application/context, prepare, selection, contexts and adapters/formats | Current obligations, budgets, exclusion, supported formats, corruption and delivery receipts. Live paired measurements below. |
| S4.1–S4.3 | application/continuation, controller and hosts/continuation | Live native turns, operator-fed stops, controlled capability loss and manual fallback. |
| S5.1–S5.5 | application/verification, domain/verification, adapters/check and identity | Freshness, conflicts, operator judgment, completion and separate proof references. Live expiry check below. |
| S6.1–S6.5 | application/missions, knowledge, discovery, observations | Intent revisions, strategy, old turns, explicit scope, stale results, cancellation and deadlines. |
| S7.1–S7.4 | domain/turn and application/controller, control | Live budget stop, local retry equivalence, permissions, interruptible and noninterruptible fixtures. |
| S8.1–S8.3 | application/controller, contexts and verification | Process exits before and after the effect, counter, operator inspection, current handoff and native option. |
| S9.1–S9.5 | application/recovery and context | Read-only timeline, retirement, file preservation, compatible proofs, dependency choice and no replay. Normalized literal filtering cannot recognize all paraphrases. |
| I1–I4 | hosts/claude-code, cli/doctor, application/control, ipc and adapters/storage | Live probe, lifecycle, local status, restricted sources and deletion. External retention stays outside Tak. |

### Observed checks and live trials

- `TMPDIR=/dev/shm taskset -c 0-3 npm run quality` passed all 146 tests across 34 files, strict typecheck, compilation and installed package checks. All 46 SPEC identifiers matched the individual evidence rows in order. No separate lint script.
- Used 23 authorized aclaude requests in this review. Three two-call probes, eight matched format runs, two four-call expiry runs and one independent synthetic state review. The probes passed after the replay fix, after schema alignment and on the final code using `TAK_CLAUDE_BIN=aclaude tk host probe claude --live`. No private source or credentials supplied. Live interruption is unsupported.
- Repeated the IL-10 expiry procedure on 0016d6d and bd05d40. Final installed code archive before documentation edits had SHA-256 b35ac4183a19866172a2241412ab03aa447e1ee43b7e1b47a17eed2d44b9154a. Both fresh sessions suggested GT. Final native plain prompt used 5,131 input and 23 output tokens in 3.49 s. JSON used 5,670 and 47 in 2.90 s. One automatic grant reached 1/1, the same event was rejected, and a separately approved steps edit resumed the same session with a third unique event and correct comparison. Applied the change locally. Both checks passed after the original 1/2 failure, persisted completion 29cdef37-c71a-4e56-aa8d-b0d9f6d5ff00. No host edits or extra follow-up needed.
- `TAK_CLAUDE_BIN=aclaude npm run benchmark:effectiveness -- --live-eight` at 6dba491 used the unchanged benchmark, sonnet low effort and no tools. All eight results matched exactly. One turn each, no follow-ups, retries, rework, abandoned tasks or Tak inference tokens. Input counts include cache reads and writes. Tiny synthetic tasks and cache differences preclude productivity or savings claims.

| Task | Format | Prep ms | Host ms | Input | Output | Host USD |
|---|---|---:|---:|---:|---:|---:|
| signatures | native | 0.0 | 3226.4 | 5027 | 4 | 0.008093 |
| signatures | json | 33.5 | 3551.8 | 5640 | 4 | 0.010545 |
| signatures | markdown | 7.4 | 2866.1 | 5814 | 4 | 0.011241 |
| signatures | toon | 24.3 | 3356.4 | 5621 | 56 | 0.010989 |
| recovery | toon | 12.0 | 4040.4 | 5636 | 5 | 0.010539 |
| recovery | markdown | 7.7 | 3004.2 | 5832 | 5 | 0.011323 |
| recovery | json | 4.9 | 3040.3 | 5658 | 5 | 0.010627 |
| recovery | native | 0.0 | 5029.7 | 5040 | 5 | 0.008155 |

The pinned diagram check (bash scripts/diagrams.sh with TAK_DIAGRAM_TOOLS) validated three LikeC4 sources, built the site and rendered twelve Mermaid charts. Vite reported a large chunk warning.

## P0-A · Native CLI integration

[I1, S4 and S7–S8 implementation](https://github.com/Y4NN777/tak/commit/e26bb12), Linux x64, Node 24.21, npm 11.19. One reviewed request starts a fresh CLI turn and optionally reviews the answer once. Existing Claude resume remains separate.

- Red first with Vitest on native-protocol, native-host and native-run before the adapters and dispatch existed. Adversarial review reproduced two failures in native-run at 3a3dec3. A synchronous pause could be overwritten by the launch transaction and a reused session accepted as fresh. Both regressions passed after e26bb12. Lost, duplicate, stale and denied turns also covered.
- Installed the npm archive. In separate temporary expiry projects, removed the obsolete equality assumption, confirmed the goal, ran `tk mission native ID claude review` via aclaude (Claude Code 2.1.358) and `tk mission native ID codex review` (0.177.4). Both recorded two causal results across process reload and left evidence pending. Three of four replies matched GT exactly in the repeat run. Claude's review did not match that exact string. No semantic success inferred from prose.
- Scope is Tak-launched ephemeral sessions. No external editor listener, native session restoration, remote cancellation guarantee or efficiency claim. Local history and billing depend on the provider.
- npm run quality passed with 159 tests, type checking, build and installed CLI smoke. Tak tracked the actual development mission and verified the three native suites through mission check and complete (423cecd1-46bf-48c8-8ca3-cfaa05935747).

## P0-B · Bounded tool use

[Reference code d5c4836](https://github.com/Y4NN777/tak/commit/d5c4836), Linux x64, Node 24.21 and npm 11.19. Extends [P0-A](https://github.com/Y4NN777/tak/pull/20) through S4–S8.

- Red first. Vitest tool-host rejected both missing tool configurations. Workspace lacked the file adapter and autonomous lacked work. The new registry test observed no Codex inspection before the fix. Checked each change with a build and targeted Vitest suites.
- Adversarial review reproduced an obsolete failure authorizing an edit at 2f0c255 when the regression test changed between assessment and planning. Bound both snapshots in 5cec919. The regression now stops before launch. Other controlled cases cover pause, extra files, links, concurrent human edits, check drift, failed checks and incomplete tool receipts.
- Installed the local npm archive. Repeated the expiry exercise in fresh synthetic projects using Claude Code 2.1.358 via aclaude and Codex CLI 0.177.4. Confirmed auth.ts as the only editable file, kept both original criteria and required only the comparison to change to expiry > now. Ran mission check on the boundary first (assertion failure), then mission work ID AGENT auth.ts. Each host produced one accepted update. Both scoped Vitest checks passed in each project. Reopened status and evidence and compared exact file contents. Completion IDs a772a2a9-82bd-4af5-a41c-c2e455942ee6 and e26045b2-6868-4b11-8289-ae1cda8fb344 respectively.
- npm run quality passed with 174 tests in 40 files, type check, build and installed CLI smoke. Rechecked both real Tak development missions on the final code via mission check and complete, three suites each. Receipts 3d92853a-c18f-4467-9662-a2f3876fd3fb and b2f8f5ae-70c3-4a80-ab0f-fc6d55fe172c.
- Only one existing root TypeScript file per approval. Host restrictions and event validation do not sandbox local Vitest. Tests execute generated code with local privileges. Use a trusted isolated project with exclusive access. A file replacement and SQLite settlement cannot commit atomically together. Inspect uncertain effects before reconciliation. No general repository editing or automatic rollback claimed.

## P0-C · Continuous interactive sessions

[Code 007a821](https://github.com/Y4NN777/tak/commit/007a821), Linux x64, Node 24.21, npm 11.19. Extends P0-A for S1.6, S3, S4.3 and S7–S8. See README for the project hook setup and trust boundary.

- Started with failing hook-protocol, interactive and hook-cli tests before each implementation. Built and ran focused Vitest checks on each staged change. Added migration 008 for expiring per-project registrations. No transcript reader, automatic dispatch or global installer.
- Adversarial review reproduced an old binding surviving a new start after a missing end, and an unnumbered stop attributed across a pause. Both failed at 5bf4461 and passed at 378ed7a. The real Codex CLI clamped a five-second SessionEnd deadline. The regression failed before 5bf4461 and passed with three seconds. The reference test caught full mandate repetition before 007a821.
- Installed the npm archive. Launched real Claude Code 2.1.358 via aclaude and Codex 0.177.4 in separate temporary projects and disposable profile overlays. The first Codex configuration mount prevented trust persistence. Retried with a writable temporary profile and reviewed all four project hooks. No global hook installation. Codex needed an initial unbound prompt after first-time hook approval.
- On both CLIs, used mission sessions and mission attach. Asked for a random marker present only in the confirmed goal and then its first four characters. Both exact answers matched on both hosts. Repeated on 007a821 with the reference path. Each session recorded two prompt and stop pairs. Verified Claude detach and removal on normal Codex exit. Unbound prompts did not create mission observations.
- The local hooks observe submissions and stops. They do not attest that a model used the context or that a task succeeded. No promise of exact pairing for overlapping turns without native IDs. Compaction, stale approvals and missing stops were exercised with fixtures. No background listener or interactive tool control tested.
- First npm run quality timed out on the existing interruption test after the effect (5 s test deadline). Both interruption cases passed in isolation. Repeated the full command with TMPDIR=/dev/shm and taskset -c 0-1, unchanged deadlines. All 187 tests in 43 files passed, plus type checking, build and installed CLI smoke. The installed Tak verified the three P0-C suites via mission check and complete, receipt 805e0f1b-2c88-410c-bb32-7b30126416ad.

## P0-D · Coordinated multi-file correction

[Reference revision 227d749](https://github.com/Y4NN777/tak/commit/227d749), Linux x64, Node 24.21, npm 11.19. Extends P0-B and S5–S8. See README for authorization, recovery and command examples.

- Started with failing tests for the unknown editableFiles key, multiple host updates, missing batch adapter and rejected multi-file mission. Built and tested each staged change. Retained the single-file CLI. Tested malformed receipts, extra or unchanged files, symlinks, missing coverage, pauses, test drift, competing writes and partial installation.
- Review reproduced a staged file diverging from the recorded host change. Fixed byte and mode checks in eed5347. A directory covering the edited file could either be rejected or trigger false drift. Fixed in 19cd189 with sibling drift coverage. Forced a process exit between two replacements. Reopening found the mixed tree, original backup and unresolved operation, but initially lacked per-file baseline hashes. Added them before dispatch in 227d749. No automatic replay.
- Ran installed tk on separate synthetic interval projects with Claude Code 2.1.358 via aclaude and Codex 0.177.4. Confirmed src/start.ts and src/end.ts, ran range and preserve checks (fail/pass), then mission work ID AGENT src/start.ts src/end.ts. One native turn each, two matched edits, only the comparison operators changed. Both checks passed after correction. Reopened status and evidence. Repeated at 227d749, completion IDs 58b46bcd-f538-413a-bcfa-ab6d24c38618 and 26a92b75-652a-4150-a54b-9b4ec1f3a206 respectively.
- Limited to two through eight existing TypeScript files, one approved turn and at most eight local Vitest checks. Requires a trusted project, exclusive access and one filesystem supporting hard links. Filesystem changes and SQLite settlement cannot commit together. A crash or conflicting edit can require manual recovery. Test failures keep the installed sources for review.
- TMPDIR=/dev/shm taskset -c 0-1 npm run quality passed locally with 214 tests across 46 files, type checking, build and installed CLI smoke. Installed Tak verified batch-workspace, batch-host and multifile through mission check and complete on the development project. Receipt a1e28b65-38e5-476b-af19-2f675c579591.

## 2026-12-29 · Distribution plan review

Documentation only, based on develop 576b947. Compared the SPEC and TODO against that revision using Python. All 46 baseline checks and 14 existing backlog rows were unchanged. Resolved 54 local Markdown links, matched 18 new story IDs to unique SPEC headings and checked the dependency graph with graphlib.TopologicalSorter. No cycles found. `git diff --check` passed. No builds, host trials, submissions or releases were performed for this review.

The owner approved the roadmap for implementation and requested integration into develop. This approval does not publish a release.

## P1-A · Verified repair loop

[Code 9f19671](https://github.com/Y4NN777/tak/commit/9f19671) on Linux x64, Node 24.21.0. See [the approved scope](docs/SPEC.md#p1-a--verified-repair-loop) and [operator instructions](docs/CLI.md#run-a-bounded-repair).

### Controlled checks and adversarial review

- S4 and S7. Added failing policy, focused workspace, loop, CLI and counter tests before each implementation. Fixed unsupported TypeScript usage during compilation. Exercised missing evidence, an unavailable result after failure, non-target drift, lost host reply, pause during checks, repetition, cycles, regression, inconclusive checks, exact exhaustion and fresh approval. The first regression test returned inconclusive on contradictory results. The loop now records the regression while the underlying verdict stays contested.
- S7.2. A second failed assertion in the same suite used to exhaust the repetition limit even when the failing test changed. Reproduced with a three-turn run and a threshold of two. Compared failed test positions without forwarding test messages (73f8e74). Reordering tests can affect this signal.
- S5.5 and S8. Injecting loss of acknowledgement immediately after completion produced a verified mission with an inspection stop. Bound the check IDs and stop to the same transaction as completion (9f19671). The stored status retains the verified decision. The fixture cannot dispatch again.
- Used the installed CLI on the Tak checkout to check repair-policy, repair-focus and repair-loop against the scoped development inputs. Reopened 3/3 verified, receipt `003e4cc0-0f9a-4d1d-abc7-bce4347f2a9d`. The developer edited Tak. The two native agents received only synthetic booking work.

### Installed host trials and recovery (S7–S9)

Used separate temporary projects. Each had four scoped boundary checks (inclusive opening, exclusive closing, positive duration, adjacent reservations) and a fifth check for valid bookings across all sources. Changed only comparison operators. Ran the checks before dispatch and compared exact final files.

1. Approved four turns with a repetition threshold of two. An external Node preload exited the Tak process after the first replacement and before saving the receipt. Reopened the mission, checked the changed file and backup, observed a refused replay, confirmed reconciliation and reran all five checks. The first operation has operator inspection in place of a host receipt.
2. Approved two turns with threshold two. One approval covered both edits and ten checks. At exhaustion the run showed 2/2 spent and three cumulative dispatches. The remaining boundary still failed.
3. Approved a new 1/1 allowance. Verified five passes, four distinct targets across four dispatches and a cumulative count of four. Checked the preservation result on every completed suite. The operator supplied approvals and inspection through a terminal harness. Other stop conditions were forced with controlled hosts.

| Host | Final installed trial receipt |
|---|---|
| Claude Code 2.1.358 via aclaude | `d55f8b67-fb6c-4299-892b-c0cc27a50421` |
| Codex CLI 0.177.4 | `0937be9c-36e4-4c07-9b2b-473f252a04c1` |

Reran both trials after the review fixes. Reading separate evidence and attempt snapshots during active checks initially encountered pending results and a newer check ID. After both processes exited, each project had 25 settled checks, including five passing preservation checks. The filesystem and SQLite still require separate recovery after interruption.

`TMPDIR=/dev/shm taskset -c 0-1 npm run quality` passed locally with type checking, 234 tests across 50 files, build and installed CLI smoke. These trials cover the scoped TypeScript and Vitest workflow. No plugin, publication, elapsed-time guarantee or comparative performance claim.

## P1-B · Packaging handoff

[Scope](docs/SPEC.md#p1-b--develop-tak-with-tak). Private Linux x64 checkout, Node 24.21.0, baseline `4535228455f61715d083a8c96daf0c4adba96a4f`. Used the installed CLI in the same project throughout. The confirmed mandate kept the existing local package, CLI, migrations, expiry example and referenced documents. No new dependency, public name, global configuration or release. Confirmation to verified receipt took 4 min 36 s (08:14:49–08:19:25 UTC, 2026-12-29), excluding setup and remote CI.

### Real session handoff

Three tool-free `mission native` turns had distinct approvals, sessions and receipts under one mandate. Before **each** turn a noninteractive invocation failed with INTERACTIVE_APPROVAL_REQUIRED and left attempts unchanged. Each host returned the correct base revision prefix and named the tests by their current status. They received criterion status and scoped progress summaries, without raw test logs or a checkout.

| Native host | Receipt operation prefix | Interactive / archive / guard | Contribution |
|---|---|---|---|
| Claude Code 2.1.358 via aclaude | 8da56d4f | pass / fail / unknown | Proposed explicit document paths after npm included 27 internal AI records. |
| Codex CLI 0.177.4 | 65acaaff | pass / fail / unknown | Reviewed the plan after recovery and requested negative tests on the actual archive. |
| Claude Code, fresh session | b4580e65 | pass / pass / unknown | Identified the remaining verification gap and recommended checking stale outputs before installing the same tarball. |

The operator paused between turns, closed the CLI, verified dispatch refusal, resumed and used `recover` and `rebuild` at interactive evidence e393f1e8. Recovery ce5420c5 retained only that passing check and kept the failure actionable. No file restoration or dispatch. A second project using the same private state saw an empty list and received UNAUTHORIZED for status, context, evidence, attempts and recovery. Repeated isolation after the corrections.

A terminal harness applied the owner's approvals for the mandate, individual turns, controls and checks. The operator captured two short progress updates, edited the manifest, scripts and tests outside P0-D, ran the builds, inspected the archives and requested completion. This was an explicit handoff with an operator pause. It did not exercise automatic interactive hooks, an in-flight host crash or autonomous edits to package metadata.

### Packaging evidence and review

- `tests/archive.test.ts` failed on the actual npm dry run and passed after b973762. `tests/pack-guard.test.ts` failed before the checker existed and passed at 6c22728. The installer checks the same tarball it installs.
- Review reproduced three stray files in standalone packing, a log, migration notes and local SQLite state. The regression failed both locally and via Tak. Narrowed the npm patterns at b267bdc. Separately packed temporary copies and observed rejection of an orphan JavaScript file and a missing 008 migration. The clean archive passed with 143 files and zero AI records.
- `TMPDIR=/dev/shm taskset -c 0-1 npm run quality` passed with 237 tests in 52 files, type checking, compilation and installation outside the checkout. Local archive SHA-256 `974aa11c3767073ceff7b2c865bad9241f0cfe1767d9407facecdc7e5a58ac94`. Installed again and reopened the same mission. An initial helper pointed one directory above the private state and was denied. Correcting the helper restored access.
- Final `mission check` artifact prefixes were interactive `66e7d3190736`, archive `4b96cc64e6e7` and pack-guard `c5fa4109aa06`. Reopened verified receipt `4cc28160-97ee-499d-a538-10071c685c2c`. Only the packaging checks needed fresh results. The receipt covers these checks, with installation and host evidence recorded separately.

The inventory verifies names. A matching path can contain stale or sensitive data. Bare npm pack can still collect matching untracked JavaScript or SQL files that the installation check rejects. No public artifact review, performance comparison, plugin generation or publication was performed.

## P1-C · Paired packaging baseline

### Method

Replayed two bounded decisions from [P1-B](#p1-b--packaging-handoff) at its starting revision `4535228`. [The fixed inputs](benchmarks/packaging-task.ts) reconstruct the broad npm entries and representative path lists. One task selects referenced documents while excluding internal records. The other preserves runtime files, migrations and expiry templates while excluding local data. Fixtures use inert contents and decoys. This measures a packaging decision under fresh sessions. It does not reproduce the whole development handoff.

The [runner at 66e7aed](https://github.com/Y4NN777/tak/commit/66e7aed) used Linux x64, Node 24.21.0, npm 11.19.0 and one sequential pass. Each host saw the same tasks with independent sessions. Compared a direct plaintext brief without Tak context against a fresh confirmed Tak mission rendered as JSON, Markdown or TOON. Forced renderings are experiments outside production selection. Markdown embeds formatted JSON. All arms use the same native transport and receipt parser, 16 KiB prompt limit, 90 s host deadline, one tool-free turn and no retry. Claude used direct → JSON → Markdown → TOON for documents and the reverse for runtime. Codex used the opposite order.

Each prompt had to preserve the goal, private scope, exclusion policy, base revision, path inventory and output contract. The Tak renderers also round-trip the canonical data. Each answer had to parse as the strict object, retain the revision and private flag, and select exactly the required paths without duplicates. Only validated literals reached a temporary manifest. The checker ran `npm pack --ignore-scripts --json` with a 20 s deadline and compared its inventory to the expected paths plus package.json. No response was executed as code. A bad answer fails, a missing receipt or failed verifier is incomplete.

Times include local preparation (including Tak store startup, confirmation, capture, rendering and cleanup), native CLI execution, verification and temporary directory overhead. Host counts include system context. Claude input includes uncached tokens plus cache reads and writes. Codex input includes cache hits already. Output is the reported total. No separate Tak model calls, tokens or inference cost. USD is Claude's reported estimate, not a bill. Codex cost and independent confirmation of the serving model are blocked by absent receipt fields. Cross-host token counts are not interchangeable.

### Observations on 2026-12-29

[All 16 measurements](benchmarks/results/p1c.jsonl) and [offline replay](docs/MAINTENANCE.md#reproduce-the-packaging-comparison). Totals below cover two tasks per row. Claude Code 2.1.358 via aclaude reported claude-sonnet-5-6. Codex CLI 0.177.4 was explicitly configured for gpt-6.3-astra. All 16 payloads retained mandatory content and all 16 answers passed the revision, privacy, exact selection and npm checks. No failures, abandoned or incomplete runs.

| Host | Brief | Input | Output | Tokens | Prep s | Host s | Total s | USD |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Claude | native | 6150 | 456 | 6606 | 0.001 | 10.793 | 15.357 | 0.0181150 |
| Claude | json | 7077 | 618 | 7695 | 2.215 | 9.295 | 14.086 | 0.0174682 |
| Claude | markdown | 7326 | 732 | 8058 | 1.493 | 9.055 | 13.127 | 0.0196042 |
| Claude | toon | 7055 | 680 | 7735 | 1.696 | 9.604 | 13.004 | 0.0180002 |
| Codex | native | 30210 | 209 | 30419 | <0.001 | 23.686 | 27.017 | blocked |
| Codex | json | 30838 | 210 | 31048 | 9.592 | 21.178 | 33.430 | blocked |
| Codex | markdown | 31078 | 183 | 31261 | 8.260 | 19.826 | 32.788 | blocked |
| Codex | toon | 30898 | 219 | 31117 | 5.668 | 20.446 | 29.715 | blocked |

The direct brief used the fewest total tokens on both hosts. Among the Tak renderings, JSON used the fewest total tokens on both. TOON had 22 fewer **input** tokens than JSON on Claude but needed 62 more **output** tokens. Claude’s direct runs had fewer cached input tokens than its assisted runs, so token and cost rankings differ. All eight Claude turns cost an estimated USD 0.0731876.

The Tak runs took less elapsed time on Claude and more on Codex in this sample. Codex runtime preparation alone took 8.772 s for JSON, 7.572 s for Markdown and 5.071 s for TOON. These observations include creating and discarding a fresh store for each assisted run. Timings do not isolate serialization or steady-state reuse. Keep the outliers. Profile local startup and storage separately before changing the default.

One owner authorization covered the development mandate and live batch. The harness supplied one brief per run and applied fixture confirmations programmatically. No individual turn required another operator decision. There were zero steering messages, clarification exchanges, retries or manual corrections in the arms by design. This cannot estimate the developer effort of writing a brief, configuring Tak or handling real interruptions. Local development checks and the batch authorization are outside the timed arms.

One sample per task, host and representation. Fresh mission IDs, CLI startup, cache state, provider routing and concurrent local development can affect counts and elapsed time. No isolated tokenizer measurement of the user prompt, statistical ranking, default format change or savings claim follows from these results.

### Verification and review

Started with failing tests for task pairing, runner telemetry, result aggregation and the missing run ledger. Adversarial checks reproduced acceptance of a negative outcome without dispatch. Commit eceef5e rejects unchecked verdicts, impossible timings and changing model provenance. Tests also cover omitted or duplicated runs, missing measurements, invalid receipts and incorrect or extra manifest fields. The ledger supports recalculating totals, not regrading unretained model responses.

Installed Tak tracked this development mission. Reopened the verified receipt `be7ec9ea-7c0e-4fa2-98a9-a7022d6d45eb` at 677cf9f. Scoped artifact prefixes for packaging-task, packaging-run and packaging-report were `fcb7f09e0b10`, `d796e6c45211` and `62f0342b1173` respectively. `TMPDIR=/dev/shm taskset -c 0-1 npm run quality` passed locally with 245 tests in 55 files, type checking, build and installed package smoke. No live host requests run in CI.

## 2026-12-29 · P1-D proposal review

Documentation only against develop 8b22682. Compared the SPEC and backlog with Git, resolved 62 local links and checked the 19 delivery stories for unique headings and dependency cycles. The 46 baseline checks, existing backlog rows and release section are unchanged. `git diff --check` passed. No implementation, runtime tests or live measurements were performed.

The owner approved P1-D for implementation. Release dependencies remain unchanged.

## P1-D · Long session reuse

### Local profile

Linux, Node 24.21.0. Run `node benchmarks/profile-session.mjs ROOT` five times per built revision. [Raw stage timings](benchmarks/results/p1d-profile.jsonl) in ms. Each cell shows median / nearest-rank p95 (maximum for five trials) of the sum of the measured phases. No host or test runner here. Eight unchanged criteria with missing evidence isolate the reference path.

| Stage | Cold | Reopen | Attached |
|---|---:|---:|---:|
| before 2350e16 | 1203.5 / 1466.6 | 463.2 / 620.5 | 93.2 / 103.7 |
| storage 96ae208 | 2180.4 / 2518.8 | 1351.5 / 2846.9 | 129.8 / 428.5 |
| stop 944c54f | 1444.4 / 1905.2 | 805.6 / 1230.9 | 86.6 / 103.3 |
| delta 1ff425b | 1202.4 / 1507.1 | 938.9 / 1486.3 | 120.6 / 238.2 |
| final 1c81dcb | 878.2 / 1478.8 | 543.6 / 773.7 | 93.1 / 132.1 |
| reviewed d665f95 | 809.2 / 961.4 | 529.9 / 792.4 | 90.3 / 124.6 |

Startup includes imports. Cold storage includes confirmation and attachment. Evidence inspection, selection and JSON rendering are separate probes. Delivery includes actual prompt handling, fresh assessment and stop. Reopen leaves the handle for the attached turn to close. Cold storage medians fell from 699 to 353 ms. Stable references fell from 577 to 183 bytes with the same 1,805-byte initial payload. Startup alone reached 1,497 ms during storage profiling. Load and small samples limit attribution. Reopening and tail latency show no reliable improvement. Keep fresh file checks on every prompt.

### Matched packaging experiment

Build the current checkout and 2350e16 separately. With explicit host approval run `node benchmarks/long-session.mjs --live FROZEN_ROOT INDEX` once per index 0–5. Use `--fixture` for offline rehearsal. The [plan](benchmarks/long-plan.ts) fixes one run per direction and arm per round, 12 batches including inspection, 16 KiB per request and 90 seconds per host call. Three concurrent lanes reverse arm assignment across directions. Real tool-free Claude Code 2.1.358 (C, aclaude Sonnet) and Codex CLI 0.177.4 (X, requested gpt-6.3-astra) resume within each four-turn session. Hosts propose JSON. The harness accepts only the exact allowed action, edits an isolated manifest and checks the archive. This tests decisions under controlled execution.

All arms receive five full briefs (initial, two handoffs, simulated compaction and superseding correction), seven follow-ups, two scripted handoffs with file state and no discretionary steering. Tak sends seven references instead of bare native follow-ups. Its local harness confirms two mandates, attaches four times including reapproval, authorizes eight checks and one recovery, pauses and resumes. No human effort timed. No extra Tak inference. Local hook events use one routing slot per host session. No installed hooks, forced host memory loss or autonomous host file writes in this experiment.

Turn 4 pauses before a process restart. Both checks depend on the changed manifest. Stale evidence must expire and private status is checked again. Turn 6 preserves the template exception. Turn 7 retracts source maps. Turn 8 exits after writing a migration entry without a stop. Turn 9 requires inspection against a local pending record before any edit. This is harness reconciliation, separate from Tak's durable dispatch tests. Final success requires every decision, both Vitest checks and exact npm pack inventory. A private-flag check does not establish API compatibility.

Cumulative Codex CLI usage was confirmed on a two-turn pilot (14,922 then 29,867 input, second turn alone 14,945). Use the last counters per Codex session and sum Claude turns. Each table shows Claude input / output / cache read / cache write / USD and Codex input / output / cache read. Codex price, cache writes and serving model unavailable. Input includes host overhead. Short bytes include the batch. Times in ms exclude downtime between processes. First action measures response arrival from leg startup, including prechecks. Total includes dispatch and local application. Components are rounded separately.

#### Original round

[Turn ledger](benchmarks/results/p1d.jsonl) with optimized runtime 1ff425b. Two [interrupted starts](benchmarks/results/p1d-interrupted.jsonl) each used four Claude calls before a wrong retention assertion stopped turn 5 before dispatch. Corrected in edc9776 and restarted separately. Runs 1 and 2 inspected correctly but failed decisions 10–12. Both failed inventory and packaging. No completion recorded. Responses were discarded so the exact cause is unknown.

| Run | Route | Arm | Correct | Pack | Bytes | Short | Prep / host / checks | Total | First 1 / 5 / 9 | Claude | Codex |
|---|---|---|---|---|---:|---:|---|---:|---|---|---|
| 0 | CXC | native | 12/12 | True | 5917 | 783 | 1838 / 66107 / 15298 | 83300 | 7965 / 16206 / 3135 | 27819 / 1061 / 24673 / 3118 / 0.07441 | 61803 / 69 / 46141 |
| 1 | CXC | frozen | 9/12 | False | 10192 | 2687 | 1420 / 76788 / 14714 | 93026 | 8224 / 17805 / 3168 | 31990 / 1209 / 27261 / 4701 / 0.09688 | 63658 / 106 / 47300 |
| 2 | CXC | optimized | 9/12 | False | 9980 | 2475 | 1989 / 63777 / 14654 | 80649 | 7096 / 15752 / 3301 | 30513 / 621 / 26498 / 3987 / 0.07357 | 63563 / 69 / 47237 |
| 3 | XCX | optimized | 12/12 | True | 10182 | 2677 | 2124 / 85271 / 16895 | 104417 | 16360 / 7640 / 9598 | 18029 / 495 / 14866 / 3149 / 0.0553 | 127921 / 192 / 94718 |
| 4 | XCX | frozen | 12/12 | True | 10192 | 2687 | 2154 / 86727 / 12488 | 101490 | 12132 / 7710 / 8501 | 17900 / 436 / 14801 / 3085 / 0.05241 | 124773 / 167 / 106255 |
| 5 | XCX | native | 12/12 | True | 5917 | 783 | 1493 / 83625 / 13714 | 98881 | 9994 / 8390 / 10242 | 15183 / 306 / 13115 / 2054 / 0.0368 | 132107 / 175 / 97121 |

A [diagnostic](benchmarks/results/p1d-diagnostic.jsonl) used fixtures for turns 1–8, then four real Claude calls with the reviewed packet choice and an explicit settlement at turn 10. All four decisions and final checks passed. This does not isolate causality. The original authorization covered 72 paired calls, eight interrupted calls, four resume probes, two counter probes and four diagnostic calls.

#### Repeat with verified settlement

The separately authorized repeat uses 94223e8 for the harness and d665f95 runtime behavior. All arms now receive the same inspection result only after matching the installed manifest and checking a single migration entry. [Repeat ledger](benchmarks/results/p1d-repeat.jsonl).

| Run | Route | Arm | Correct | Pack | Bytes | Short | Prep / host / checks | Total | First 1 / 5 / 9 | Claude | Codex |
|---|---|---|---|---|---:|---:|---|---:|---|---|---|
| 0 | CXC | native | 12/12 | True | 6008 | 874 | 2397 / 66190 / 23108 | 91723 | 7549 / 38152 / 2721 | 27292 / 740 / 25658 / 1606 / 0.04484 | 61739 / 69 / 46093 |
| 1 | CXC | frozen | 12/12 | True | 10283 | 2778 | 4641 / 62839 / 28065 | 95648 | 7518 / 35634 / 3202 | 31031 / 666 / 26800 / 4203 / 0.07826 | 63477 / 69 / 47179 |
| 2 | CXC | optimized | 11/12 | False | 10169 | 2690 | 2731 / 82067 / 24774 | 109632 | 6829 / 37555 / 2976 | 30790 / 710 / 26602 / 4160 / 0.07738 | 63484 / 123 / 47174 |
| 3 | XCX | optimized | 12/12 | True | 10195 | 2690 | 838 / 81728 / 38795 | 121412 | 12121 / 5495 / 7299 | 17922 / 470 / 14822 / 3086 / 0.05398 | 125897 / 157 / 92816 |
| 4 | XCX | frozen | 12/12 | True | 10283 | 2778 | 1075 / 113923 / 11794 | 126991 | 13770 / 5083 / 11103 | 18098 / 515 / 14917 / 3167 / 0.05616 | 124568 / 152 / 92928 |
| 5 | XCX | native | 12/12 | True | 6008 | 874 | 1454 / 84107 / 12836 | 98434 | 13411 / 4980 / 12393 | 15142 / 287 / 13715 / 1413 / 0.0269 | 121818 / 133 / 91188 |

Repeat run 5 stopped before turn 9 when a concurrent harness edit imported a helper ahead of its build. The temporary directory had been cleaned. Reconstructed the same native inputs from the eight accepted decisions, checked arm, host, mode, prompt size and check outcomes, and started the planned fresh Codex session. The first eight rows retain the original measurements. The four restored rows exclude reconstruction time. No duplicate host calls. This limits the timing comparison.

All six inspections and the following decisions passed. Optimized run 2 failed the turn 6 template decision with a full mandate after the compaction signal. The constraint was present. Its first six prompt lengths match frozen and there had been no delta in that session. Final checks rejected the missing file. Five of six deliveries succeeded. The harness does not retry an incorrect decision. Treat the model error as an observed failure with unknown cause.

Compared with frozen, the seven optimized follow-ups saved 88 bytes per route in the repeat. Run 2 also omitted a failed selection from the handoff, which is not a saving. Native used fewer bytes and delivered both times in both directions. No general savings, reliability or speed claim. Keep the old status packet whenever a delta would not reduce bytes. No change to canonical format, evidence freshness, host permissions or native session ownership.

### Review and reproduction

Run `node benchmarks/long-report.mjs benchmarks/results/p1d-repeat.jsonl` for totals or give it the original ledger. `node benchmarks/long-session.mjs --check FROZEN_ROOT INDEX` uses scripted decisions and real local checks. Indices 1–4 reproduced all 48 current status maps, revisions and next actions against independent fresh reads and verified four packages. The offline build includes the final binding-reset guard added after the live builds. Targeted tests exercise that guard. They do not replace the host outcomes.

Regression tests first exposed a partial migration batch, repeated artifact measurement on stop, absent deltas, ambiguous unnumbered acknowledgements (also through compaction and detach), a larger delta when all criteria changed and a grader that trusted decisions without verified artifacts. The fixes keep one pending and one acknowledged digest set within the existing session limits. Authority is checked on each event. A late unnumbered stop across unresolved prompts cannot establish a reference. Explicit session restart requires attachment again. Tests cover scope isolation, changed evidence and stale approvals. The profile and hook tests do not simulate arbitrary host transcript eviction.

The checked archive installed locally with `npm pack` and `npm install --prefix`. The installed CLI verified the development mission after running `mission check` for database, mission-reuse and long-session, then `mission complete` and a fresh status read. Each code change passed a TypeScript build and focused Vitest checks. An initial `npm run quality` on two CPUs timed out in interruption and preparation at the 5 s test limit (258/260 passed).
The unchanged suite passed on retry with `TMPDIR=/dev/shm taskset -c 6-8 npm run quality` (57 files, 260 tests, typecheck, build and package smoke). No test thresholds changed.

#### Owner-requested six-delivery gate

The original 4/6 and repeat 5/6 remain above. This third round uses the same oracle, checks, inventory and schedules. A failing policy test showed that the previous instructions left the exact selection count implicit. The shared brief now explicitly requires one path per batch and separates mandatory templates from excluded tests. The wording change applies to every arm. No change to the Tak runtime or scoring to accept an invalid artifact.

Run `node benchmarks/long-session.mjs --bounded FROZEN_ROOT INDEX` at 56d85de with the same built 2350e16 baseline. The owner authorized 84 calls. One correction is allowed per session and at most two per run, after a rejected proposal and before applying any edit. A correction repeats the batch without giving the expected answer. Rejected usage is nested in the [ledger](benchmarks/results/p1d-gate.jsonl) and already included in totals. The first-action column measures time to the accepted choice. Reproduce the table metrics with `node benchmarks/long-report.mjs benchmarks/results/p1d-gate.jsonl`.

| Run | Route | Arm | Correct | Pack | Bytes | Short | Prep / host / checks | Total | First 1 / 5 / 9 | Claude | Codex |
|---|---|---|---|---|---:|---:|---|---:|---|---|---|
| 0 | CXC | native | 12/12 | True | 6262 | 874 | 1879 / 52041 / 18036 | 71972 | 12858 / 7661 / 3314 | 27849 / 895 / 24786 / 3035 / 0.07172 | 61859 / 69 / 59358 |
| 1 | CXC | frozen | 12/12 | True | 10537 | 2778 | 2552 / 46514 / 11338 | 60460 | 12291 / 8004 / 3164 | 31325 / 635 / 27010 / 4287 / 0.07928 | 63620 / 69 / 47266 |
| 2 | CXC | optimized | 12/12 | True | 10612 | 2853 | 2381 / 69322 / 11574 | 83302 | 12150 / 12027 / 6655 | 37062 / 1379 / 31997 / 5033 / 0.12326 | 63601 / 69 / 47254 |
| 3 | XCX | optimized | 12/12 | True | 10449 | 2690 | 998 / 116701 / 9822 | 127596 | 10694 / 6742 / 8562 | 18362 / 581 / 15071 / 3277 / 0.05915 | 124520 / 133 / 100331 |
| 4 | XCX | frozen | 12/12 | True | 10537 | 2778 | 1181 / 117270 / 14354 | 132911 | 16883 / 8808 / 9864 | 17879 / 331 / 14827 / 3038 / 0.04953 | 124756 / 133 / 93063 |
| 5 | XCX | native | 12/12 | True | 6262 | 874 | 1614 / 126787 / 36538 | 164968 | 50962 / 6841 / 9823 | 15469 / 304 / 13350 / 2105 / 0.03946 | 121910 / 133 / 91257 |

**6/6 verified packages.** All 72 scheduled turns succeeded after one bounded correction (73 host calls). Claude Code in optimized run 2 needed a second proposal on turn 2. The first was rejected before writing. All six inspections were correct on the first attempt. All 12 final checks passed and all inventories matched. No fixture substitution, reconstructed leg or abandoned run in this round. The correction adds 163 bytes and outweighs the 88-byte reference reduction on that route. This gate demonstrates delivery on this workload with feedback. It does not demonstrate a general advantage over native tools or resolve the cause of the earlier rejected decisions.

The installed Tak CLI correctly invalidated the prior completion on changed benchmark inputs, checked database, mission-reuse and long-session again and returned verified after a fresh completion.

## 2026-12-29 · REL-01 ownership and distribution identity

The owner approved the [REL-01 decisions](docs/SPEC.md#rel-01--ownership-and-licensing). GitHub returned the same ID (171065166) for the active account and the owner of the public repository. The GitHub display name matches the configured Git author. The historical extension paths from a second human contributor are absent from this checkout. The release review still needs to check all redistributed components.

On the public npm registry, `npm whoami` returned HTTP 401 in and outside the checkout. `npm view @y4nn777/tak name` returned HTTP 404. Neither response proves ownership, availability or permission to publish. No publication or reservation attempted.

The archive guard first rejected a fixture containing LICENSE and NOTICE. After the fix, `vitest run tests/pack-guard.test.ts` passed, including missing-member cases. The license matches the [Apache text](https://www.apache.org/licenses/LICENSE-2.0.txt) byte for byte. A local `npm pack` contained exactly 145 expected files. Both legal files matched the checkout and the private manifest declared Apache-2.0. A limited check for home directory paths and file URLs found none. This development archive still contains source maps and technical documents. Repeat inspection on release candidates.

The owner confirmed the distinct personal npm account. On 2026-12-29 the public registry returned `they4nn777` for `npm whoami` and 404 for `npm view @they4nn777/tak name`. The [personal scope](https://docs.npmjs.com/about-scopes/) matches that identity. No existing package was visible. This check neither reserves the name nor proves future publish access. GitHub remains Y4NN777. Local quality passed (263 tests, build and installation) before the identity documentation update.

## 2026-12-29 · PKG-01 local release artifacts

At c4db863 on Linux, `npm run build:artifacts -- DIR` produced @they4nn777/tak 0.2.0-alpha.1 (77 entries) and the private tak-claude and tak-codex adapters (five entries each). Each contains LICENSE and NOTICE. The pinned local host targets match the observed version commands for Claude Code 2.1.358 and Codex CLI 0.180.0. This is a packaging check. No native plugin installation or model request occurred.

`npm run verify:artifacts -- DIR` installed the three archives together under a fresh path with spaces, checked doctor, reopened a mission from a separate CLI process, read SQLite schema 8 and matched both adapters against installed CLI hook output. The new installed core checked the development mission's pack-guard, artifacts and release-install tests and recorded verified completion.

Focused tests failed before the manifest, inspection, build and verification functions existed. Review identified that copying all tracked modules would include unrelated source files and that the initial screen missed additional absolute paths and URLs containing credentials. Regression tests now cover the compiler import closure, private markers, archive drift, changed bytes, mixed revisions and migration gaps. Content screening is heuristic. The build depends on a trusted checkout and installed compiler. An independent review of future release candidates remains required.

Local `npm run quality` passed typecheck, 268 tests in 59 files, build and the separate development package smoke test.

## 2026-12-29 · PKG-02 guided first use

On Linux, built the local release from 3f7ee48, installed its scoped CLI in an external prefix and ran the development mission through that installation. Tak recorded passing doctor, setup and release-install checks and verified completion. The installed release test uses util-linux `script` to exercise both host choices with executable stand-ins and a temporary profile. It checks refusal before creation, approved configuration against `tk hooks` and a byte-identical second run.

A separate disposable project with spaces and an apostrophe in its path used the actual local aclaude and Codex executable paths for discovery. Both were detected. For each host, piped approval failed, terminal refusal preserved existing bytes, approved installation preserved an unrelated Stop command and an unrelated value, and repetition made no change. No unrelated value appeared in the preview. No real host session, inference, plugin registration or global settings changes were involved.

Focused tests initially failed on absent diagnostics, hook planning, approval and installed first-use coverage. Review reproduced loss of duplicate keys during JSON rewriting and writes into custom global directories pointing at project settings. Tests now reject those cases, unsafe links, changed settings, invalid UTF-8 and lossy numeric conversions. Some early focused runs exceeded the default test deadline under load. Rechecks passed using temporary storage without increasing the deadline. Setup assumes a trusted local project and a single settings editor. Rechecking bytes before replacement cannot exclude a concurrent edit during the final filesystem operation.

Local `TMPDIR=/dev/shm taskset -c 6-8 npm run quality` passed typecheck, 278 tests in 60 files, build and development archive installation.

## 2026-12-29 · PKG-03 Claude Code plugin

Built the test marketplace with `node scripts/plugin.mjs claude NEW_DIRECTORY`. Claude Code 2.1.358 validated the final plugin without warnings. In a Linux temporary home overlay, aclaude installed it from that marketplace. A synthetic mission was created and confirmed in Tak, attached in a separate terminal and delivered to an interactive session with tools disabled. The reply matched a random marker absent from the prompt. Tak recorded prompt and stop. The operator path exercised pause, resume, status, evidence, recover preview and restart new. These were CLI operations alongside the session. Only /tak:pause was separately invoked through the skill UI. No human criterion was judged by the agent.

A separate profile disabled the installed plugin before startup. The prompt produced neither the marker nor a registered session or observations. The subsequent change was skill guidance only. An early harness read head at the wrong level and was rerun using status. Review found that the host suggested sending shell output into chat. After the instruction change the same skill requested a separate terminal. Guidance cannot enforce client behavior.

Focused tests failed first for the absent builder, event file, explicit invocation guard and operator guidance. The local Tak development mission verified tests/interactive.test.ts and tests/plugin.test.ts again on f31c1a9. No live marketplace publication or persistent client configuration.

The first full suite exposed an intermittent EPIPE writing unused input to an already exited shell in the routing test. Removed that artificial write and exercised a spaced executable path. The actual hook input contract is tested separately in hook-cli.

PR #33 first failed on both runners because their coreutils rejected invoking echo under another basename. The link now retains the utility name inside a directory with spaces.

## 2026-12-29 · PKG-04 Codex packages

On Linux with Codex CLI 0.180.0 the initial local installation showed six skills but zero hooks. Declaring the hook file in extensions.com.openai fixed discovery. Before trust, /hooks showed four pending, none active. Tak listed no session. The explicit operator path returned status, evidence, recovery preview and restart data. After review and approval, a prompt registered the session. Once attached, the client returned a random marker absent from the prompt. Tak recorded a prompt and stop.

Extracted the separate directory ZIP into a temporary marketplace in a new home overlay for the same project and mission. No local Tak plugin or project hooks were configured in this profile. The previous session remained in the Tak store. /hooks showed zero session handlers. With a reviewed instruction from restart new, $tak:continue returned the marker. $tak:verify declined to claim completion with a human check outstanding. Session and observation counts did not increase. Tools were disabled for both trials. The directory itself was not tested or contacted for publication.

The focused tests failed first on the unsupported targets. Review checked explicit hook routing, rejection of existing output, exact archive membership and the absence of app or hook references. Rebuilt the local tree and unpacked ZIP from the implementation and compared both with the trials using diff -qr. Both matched. Tak verified the interactive and plugin tests on 61694f0. Building and testing the ZIP requires zip and unzip.

## 2026-12-29 · Interactive mission walkthrough

Selected the five-stop mission diagram from five HTML proposals. The initial copy omitted resuming the paused mission. A Chromium assertion caught this before revision. The final copy makes resumption and the operator edit explicit. With Playwright, checked all five steps, restart, keyboard selection and horizontal fit at 320, 390, 768, 941, 1024 and 1440 px. No external assets, model calls or CLI access from the example. Source for Pages is site/index.html only.

## 2026-12-29 · PKG-06 upgrade and removal

On Linux x64, built and installed the scoped packages from 8a0cffa. Ran `node scripts/verify-upgrade.mjs OLD_PACKAGE_DIR NEW_PACKAGE_DIR` with the retained IL-10 schema-7 installation and the installed schema-8 core. The rehearsal uses disposable stores, synthetic checks and an interrupted host double. An injected failure during migration rolled back the new table and ledger entry. Reopening with the old installation preserved both snapshots. Retry retained the active decision, pending candidate, evidence, attempts, heads and IDs. The unknown attempt still required reconciliation. Explicit I4 deletion removed the active decision after restart without changing the other mission. Initial synthetic stops without matching rule or check state were rejected before the fixture was corrected.

Installed both native plugins into temporary profiles with spaces, removed both in each order with the real Claude Code and Codex plugin and marketplace commands, and verified the surviving installation, unrelated settings and unchanged database SHA-256 after each removal. No model calls. Both generated SessionStart commands registered synthetic sessions with the installed core. The pre-guard CLI and mismatched version arguments refused the events before creating TAK_HOME. Existing unversioned hooks need replacement.

Red tests reproduced acceptance of unknown or renamed migrations, attempted writes on a history gap, missing plugin guards and initialization with no migration files. Review added the unrelated database case. Tak verified control, database, interruption and plugin tests. Older binaries cannot retroactively enforce the new schema checks. Keep the closed original store until the upgrade trial succeeds.

## 2026-12-29 · PKG-07 compatibility matrix

See [Compatibility](docs/CLI.md#compatibility) for the tested surfaces and filesystem assumptions. The initial installation check inherited the developer environment and reported no runtime evidence. Added a clean home, empty npm cache and PATH restricted to node and tk. The harness invokes npm and util-linux script by path. No native compilation or lifecycle scripts. This is a constrained profile on a developer machine, not a fresh OS installation.

Ran the installed archive checks on the same 8a0cffa candidate with Node 22.20.0 and 24.21.0. Verified the loaded linux-x64.node path inside the installation and queried SQLite directly. The first negative assertion failed because the gate never exercised a missing binding. With the prebuild hidden in a disposable installation, fresh doctor and manual setup processes now fail closed, preserving database bytes. Restoring the binding recovers the original mission. Tak verified setup, release-install and plugin tests on 9508598.

PKG-06 exercised the current local packages on both real CLI clients without inference. The earlier PKG-03 and PKG-04 interactive trials predate the version argument. The separately authorized interactive rerun is recorded below. No channel needs PKG-05 for this workflow.

## 2026-12-29 · PKG-07 client requalification

Rebuilt the scoped archives from merged revision 1c19df8. The clean profile checks passed on Node 22.20.0 and 24.21.0 with SQLite 3.54.1. Repeated the schema-7 rollback and upgrade against that installed core. PR #37 had four five-second timeouts on its first Node 22 run. All seven tests in those files passed locally on 22.20.0 and the unchanged CI job and post-merge matrix passed.

On Node 24.21.0 the two local plugin trees matched the generated artifacts byte for byte. Used separate temporary home overlays, synthetic Git projects with spaces in their paths and tools disabled. An initial trust prompt covered the parent directory, so the trial was restarted with dedicated repository roots before submitting any prompts. Three prompts total. Claude Code 2.1.358 via aclaude discovered its session at startup. Codex CLI 0.180.0 required reviewing the four hooks and sending one neutral prompt for discovery.

After explicit attachment, each client returned its own random marker from the Tak mandate. Neither marker was in the corresponding user prompt. Both missions recorded interactive-prompt and interactive-stop. No completion or human verdict was inferred. These trials cover CLI delivery, not public listings or desktop apps.

## 2026-12-29 · REL-02 candidate review

Reviewed the installed scoped core, private adapters and both plugin formats against [REL-02](docs/SPEC.md#rel-02--release-review). The npm account was they4nn777 and the scoped package lookup returned 404. This does not reserve the name or prove publish rights. No upload.

- The installed dependency review initially had no gate. The lock and installed tree now have to match seven reviewed runtime packages. Six declare MIT and TypeScript declares Apache-2.0. The core includes THIRD_PARTY.txt. npm installs dependencies separately. TypeScript includes ThirdPartyNoticeText.txt. js-tiktoken 1.0.21 declares MIT but ships no separate license file. Recheck notices before vendoring anything. Installation disabled lifecycle scripts and used the bundled better-sqlite3 Linux x64 prebuild. No fallback compiler is assumed.
- Plugin generation initially accepted an absolute home path in a synthetic NOTICE. All three targets now share the npm content check before output. The check recognizes specific patterns and cannot establish that arbitrary text is public. Inventory review found no source maps, store, private profile or developer documents in the candidate.
- Installed verification previously stopped at printing settings. For each client the new check executes the generated commands with synthetic events. Piped attachment fails, delivery requires terminal attachment, pause and disable suppress context, resume requires renewed approval and the operator can still inspect observations. The restricted marker and raw prompt were absent from replies and database bytes. Explicit deletion is separate. Control and dispatch suites cover dependent deletion, denied context, stale authority and ungranted writes (I2–I4, S3.3, S7.3).
- The host supplies event JSON. The handler uses project and session identifiers, the private SQLite store and scoped project files for evidence. The attached host receives the reviewed goal, applicable decisions and status. The optional HTTP path previews the exact recipient and payload before approval. The host controls its own history. Checks run trusted project code and can have external effects. File edits and continued execution require separate approvals. Review the absolute TAK_CLI and do not combine native and project hooks.

Tak verified the five control, dispatch, inventory, plugin and installed release suites at 800b172. Replayed real Claude Code and Codex local removal in both orders with temporary profiles against the previously qualified core (runtime unchanged). The surviving plugin, unrelated settings and store checksum matched. No unresolved release-blocking defect was observed in these checks. Repeat review after artifact changes. No distribution approval is implied.

## 2026-12-29 · REL-03 candidate walkthrough

The [guide](docs/GETTING_STARTED.md) is the scoped core README and the kit entry point. The first guide and kit checks failed on missing content and a missing build command. The installed test now extracts the ZIP, checks its SHA-256 inventory, compares the two guides, checks marketplace hook presence and directory hook absence, then verifies the actual installed release. Package installation needs npm registry access.

An independent agent with no repository context used only an early staged kit corresponding to 85d5d4b on Linux x64, Node 24.21.0 and npm 11.19.0. This was an agent rehearsal. No external host, model dispatch or developer feedback was involved.

- Interventions in order: created a temporary HOME and clean Bash, unpacked and located the guides with unzip, tail and find, checked versions, located Node and npm with command -v in the original shell, checked date and architecture, restored their directory to the temporary PATH and read the end of the local npm log while waiting. The minimal PATH had hidden the installed prerequisites.
- A stray newline at the second check produced NOT_APPROVED. The agent inspected evidence, confirmed the first pass survived, and repeated check_pair, running the contract once extra. No outside assistance.
- Contract passed and equality failed. After retiring “Equality is valid”, fresh checks reproduced both outcomes. Recovery and the manual new-session preview preserved the goal, constraints, criteria and first passing check without dispatch or host history. Changing >= to > yielded two passes. A new process recovered the verified receipt. Local uninstall removed eight packages and left the project and store intact.
- Regression checks initially found no guard for an unset uninstall prefix and no explanation of hostStop. The guide now separates interactive blocks, documents refusal recovery, restores trial paths and distinguishes verified work from host cancellation. The first-read trial predates those edits.

At 60b6b27 Tak rechecked the plugin and installed release suites and reopened their verified receipt. The human trial ZIP built at that revision passed its checksum inventory. Compared with the agent's core, only the README and revision field changed. Use the [feedback form](docs/FEEDBACK.md) to collect the separate human walkthrough privately. No publication.

## 2026-12-29 · REL-04 local rehearsal

Fetched main 20ac235 and develop c636a85. The symmetric difference was 6 / 278 commits. Main's three prior PR merges and three README edits left a content conflict. Merged that history into the task branch, retained the author's motivation and kept current setup guidance. Main-only count then reached zero. No remote promotion or tag.

- The gate, draft and main-divergence tests first failed without their respective implementations. The release review requires all 46 SPEC IDs plus the extension checklist. A review found the archive could be replaced after inspection. A regression initially failed on the missing digest contract. The script now pins the kit before extraction and compares it again at draft creation. Synthetic missing, failed, repeated, mismatched, altered and withdrawn candidates were refused. A complete synthetic checklist reached owner review only.
- Tak invalidated the initial install check when the inputs changed mid-run. On 0ad2766 the promotion and installed package checks both passed and the reopened Tak receipt was verified.
- The first rehearsal stopped before any draft with five timeouts in four suites. Repeated with VITEST_MAX_WORKERS=2, executable tmpfs and pinned diagram tools, unchanged test deadlines. Local promotion a373b9d25de1c16fd2dbc6f49df615c4d63d95e7 had parents 20ac235 and 0ad2766, identical tree to the latter, and local annotated tag v0.2.0-alpha.1. Fresh npm ci, npm run quality (295 tests), LikeC4 validation and build, 12 Mermaid diagrams, kit checksums, installed package inspection and generated hook checks passed. The local draft digest was 9506b6de6758fefb6d897b4ecb6a4143ed67c8a13c06fcf9e4a7d51296579820. Initial unknown evidence blocked review. Retiring a disposable copy blocked further review.
- Candidate a373b9d was subsequently withdrawn. Claude probe, expiry comparison, automatic and edited assisted turns, booking repairs, both Node installs, rollback and both plugin removal orders succeeded there. Codex 0.180.0 failed the first repair with INVALID_NATIVE_RECEIPT. The mission stayed at reconcile and the original target was unchanged. Two new synthetic trials recorded lifecycle metadata only. Codex surrounded the file change with tool_call events named exec. The existing parser rejected that sequence. No prior result is carried into the replacement.
- A focused test reproduced INVALID_NATIVE_RECEIPT before 044ab22. The adapter now unwraps only an adjacent matched pair around one file update group. IDs, reviewed paths, successful completion and final answers remain required. The command tool remains disabled. Extra tools, wrong paths, interleaved commands, incomplete or mismatched wrappers and failed edits still fail closed. All 19 targeted tests passed.

Replacement rehearsed from 044ab22 with local merge 3a9028f3f35baca9acf2fccdffea2d8d8e55a76e. No remote on the clone. The annotated tag resolved to that merge. The draft digest was e302dd54d8eee08db79f0856cf29535d848bba68fd14a2d85614e36e857e0d25. Kit SHA-256 b499bce318ef4ed325fb129b8b0bfde5f6ba9d9ba51eb31d174cf13456ef0d22, scoped core 85c8989d23c8bcd9027675e8dda1da9ffe30648b6c80fdd8babdc3c119107eeb. Tak reopened both development checks as verified after the code change.

- Repeat procedure in [maintenance guide](docs/MAINTENANCE.md#rehearse-a-release). Replayed the [IL-10 fixture suites](#acceptance-evidence) in npm run quality, 296 tests across 62 files. Compiled LikeC4 and 12 Mermaid diagrams. Fresh installation, reviewed hook commands, checksums and refusal after withdrawal passed. The independent live Claude Code 2.1.358 probe verified a reply and a distinct same-session resume. The scoped expiry fixture preserved the contract and failed at equality before and after retiring the bad assumption.
- Reinstalled the same core on Linux x64 Node 22.20.0 and 24.21.0, SQLite 3.54.1. Both clean-profile checks covered the missing native binding and reviewed hooks. Repeated schema 7 rollback and migration to 8, active and interrupted missions, scoped deletion and both orders of local plugin removal. The other plugin, unrelated settings and store checksum survived.
- P1-A on the installed replacement with Claude Code 2.1.358 via aclaude and Codex CLI 0.180.0. Each began with four failing booking boundaries and a passing preservation check. Forced exit after the first effect, verified replay refusal and reconciled. Both stopped at the two-turn limit, then finished the fourth fix on a separate authorization. Reopened both as verified with four finished attempts each. All four target files matched the expected edits.

### IL-10 replay on the replacement

Compared the installed package against the extracted core at 3a9028f and rechecked the kit digest before resuming the same fixture. Claude Code via aclaude, Sonnet 5.6, no tools. Both fresh sessions selected GT. The operator applied the same one-character correction in each disposable project. Both went from 1/2 to 2/2. One paired sample provides no basis for a performance claim.

| Initial request | Input including cache | Output | Wall seconds |
|---|---:|---:|---:|
| Native | 5130 | 4 | 2.38 |
| Tak restart context | 5684 | 93 | 2.98 |

The initial Tak reply, one automatic turn and one edited assisted turn had three distinct events in one session. The automatic turn explained the correct strict comparison in prose. It did not return the bare GT code. The assisted turn returned numbered steps. Redelivery of the stop was rejected and the automatic budget remained 1/1. Fresh contract and boundary checks passed. A new status process reported verified after completion (7363c5a6-6f7f-4bd9-9521-bb8fd38c8028). This completes the live replay alongside the 46-row IL-10 fixture map. Total live usage across this rehearsal and the withdrawn build was 27 of 36 authorized calls.

The independent human REL-03 review remains open. P1-B and P1-C have historical results only for the real packaging work. Their candidate-specific entries remain unknown. This rehearsal does not approve distribution. Recheck the actual release commit and reviewed bytes before publication.

### Source promotion preview

The initial #42 preview at 0372945 failed on Netlify while both Node matrices passed. GitHub reported a failed deploy without a detailed cause. The local site check first failed with ENOENT for netlify.toml. Explicitly scope the build and publish root to site, whose only file matches the existing GitHub Pages HTML. The local nonempty-file build command and isolated site check passed.

The preview at 4fad19b exposed an inherited Next.js plugin on this HTML-only site. It rejected identical base and publish directories. The regression first failed on the missing static-site override. Build into a separate public directory, copy only index.html and opt out of the inapplicable framework adapter. A temporary build with an unrelated input verified the output file list and exact HTML bytes.

[PR #41](https://github.com/Y4NN777/tak/pull/41) merged without squash at 0372945. [#43](https://github.com/Y4NN777/tak/pull/43) isolated the site and [#44](https://github.com/Y4NN777/tak/pull/44) corrected the framework configuration. At 7511942 both Node matrices passed, the Netlify preview served the original HTML with its preview toolbar and the GitHub Pages file matched site/index.html byte for byte. The local suite passed 297 tests. See [PR #42](https://github.com/Y4NN777/tak/pull/42) for the separate promotion and its final checks. The site and documentation changes did not alter the tested CLI sources.

## Assisted Linux trial

On 2026-12-30 a developer reported using the 0.2.0-alpha.1 kit on Linux x64 with assistance preparing commands. The developer confirmed the steps. Both criteria remained verified after reopening. Editing the source invalidated both and restoring it restored verification. This is reported behavior, without an independently matched archive digest. The trial did not demonstrate the manual host handoff, plugins or removal and cannot close REL-03.

The report identified raw JSON and repeated confirmations, a Vitest-only runner, weak discrimination by always-passing tests and manual setup friction. See [first use](docs/SPEC.md#tc-08) and [verification](docs/SPEC.md#tc-09).

## TC-01 local observation and consent

2027-01-01 · Linux x64, Node 24.21.0, schema 9. TC-01 passed for the bounded on-demand CLI at 7a8e851. No TC-02 or dashboard acceptance is implied.

- **Local checks.** Missing policy module, undefined memory store and missing CLI command reproduced before their implementations. Run `npm run quality`. Type checking, 317 tests, build and installed package checks passed. The first attempt to prepare the documentation commit included an untracked, intentionally failing CLI test. It was isolated before checking that commit. The kit test builds from committed source.
- **Review.** Three tests exposed retained unpaired responses, a filtered prompt echoed by the reply and residual reply content after forgetting a prompt, including unnumbered turns. See `tests/memory-store.test.ts` for the fixes, in-flight revocation, stale approval, source expiration and fresh connections. `tests/memory-cli.test.ts` checks both host envelopes, excluded drafts, secrets, exports and pre-consent data. These are fixtures. Search and export use the same remaining rows without a separate index.
- **Upgrade.** `node scripts/verify-upgrade.mjs PREVIOUS .` against the installed schema 8 core passed forced rollback, retry, active and interrupted state preservation and scoped deletion. No collection grants are created on migration.
- **Operator path.** In a fresh temporary project, piped confirmation was refused. In a terminal, restrict replies, start manual D with prompt and reply, inspect effective prompt-only fields, add a line, find it by substring, forget it and revoke. The reopened list was empty. A separate development mission ran the memory-policy, memory-store, memory-cli and interactive Vitest files via `tk mission check`. An earlier receipt went stale as sources changed. Rechecking all four and completing against the fresh fingerprint returned verified after reopen.
- **Live observations.** Six authorized synthetic turns in isolated profiles, without tools or repository context. An initial sandbox argument error ended before launching either client. Claude Code 2.1.358 via aclaude used two B turns across two sessions. Each yielded a submitted prompt and a nonverbatim reply marker with no turn ID. Codex 0.180.0 used two discovery turns without consent and two C turns after approval. The latter supplied prompts and final replies with matching turn IDs. The last turn on each host ran after the echo fix. No live tool records, drafts, continuous service, host reasoning delegation or ChatGPT integration were tested. No distribution candidate was qualified.

## TC-02 requests across sessions

2027-01-01 · Linux x64, Node 24.21.0. TC-02 passed on the local implementation at 6fab8bc. Requests are operator-selected spans of retained prompts. No automatic classification, interruption inference or distribution qualification is claimed.

- **Local checks.** Missing request storage, link, offer, handoff and CLI operations failed their focused tests before implementation. Run `npm run quality`. All 327 tests, type checking, build and package checks passed. `node scripts/verify-upgrade.mjs PREVIOUS .` against the compiled schema 9 parent ad6f227 passed forced rollback and upgrade to schema 12 with existing active and interrupted missions.
- **Adversarial review.** Reproduced a later reply incorrectly accepted as an offer for an earlier unnumbered turn and an outdated unlink approval withdrawing a concurrent handoff. Both regressions pass after correction. See `tests/requests.test.ts`, `tests/request-handoff.test.ts` and `tests/request-cli.test.ts` for isolation, stale authorization, erasure, mandate changes and single-mission delivery. A separate Tak development mission confirmed four Vitest criteria including memory-store and verified them against fresh file identities after reopening.
- **Live walkthrough.** Six synthetic tool-free calls in temporary profiles, three at 14d482d and three after fixes at 6fab8bc. In each run the operator submitted one three-part prompt in mode C. Claude Code 2.1.358 via aclaude returned an offer. The operator split the prompt, recorded the offer, linked two confirmed missions, corrected a mistaken link and left the question unassigned. After Claude exited, a fresh CLI process recovered all three. Codex 0.180.0 used a discovery turn and a turn with only the first mission attached. Only its marker appeared and only that mission had prompt and stop receipts. A separate project saw no local requests before handoff and received the reviewed excerpt through `request incoming` with no host sessions or collection grants. Fixture tests also check the exact context payload. The marker alone cannot establish isolation.

## TC-03 interruptions and branches

2027-01-01 · Linux x64, Node 24.21.0, implementation ff9eeb6. TC-03 passed for explicit request events and attached hook gaps. No claim of automatic intent classification, background inference, agent-native forking or physical rollback.

- **Local qualification.** Missing path module, missing request transitions, absent hook gap events and unsupported CLI command failed before implementation. `npm run quality` passed 343 tests, type checking, build and packaging. `node scripts/verify-upgrade.mjs PREVIOUS .` against compiled 620f12c verified rollback and retry from schema 12 to 13. The Tak development mission ran request-path, request-interruption, request-journey and interactive through `tk mission check`. A fresh fingerprint completed all four and remained verified after reopening.
- **Adversarial review.** Reproduced a pending submission disappearing on detachment and a replacement still accepted after its proposed successor forked during approval. Both regressions passed after correction. The deterministic fixtures also inject duplicate submissions, repeated compaction, out-of-order stops, an unknown receipt with one dispatch, sibling regeneration and an abandoned-path correction. See `tests/request-interruption.test.ts`, `tests/request-path.test.ts` and `tests/request-journey.test.ts`. Unknown operations require inspected reconciliation. No test inferred a resumed turn from a stop.
- **Live host journeys.** Seven synthetic tool-free calls in temporary profiles, one Codex discovery plus three turns per direction. Claude Code 2.1.358 via aclaude and Codex 0.180.0 each received a prototype request and a license question as origin, and a marker-bound handoff as recipient. The operator tracked the side question, recorded interruption and answered it. Codex reported the specification and slides ready. Claude declined to assert readiness without evidence. Both returned the correct mandate marker. The original request stayed interrupted until the operator confirmed the new attached generation. Interruptions were operator-recorded between turns, not injected native process failures.
- **Evidence exercise.** A local harness supplied a temporary HTML prototype and Vitest checks separately from the agents. For both host journeys and a third manual-only mission, check spec and slide fixtures, click Checkout in offline headless Chrome, inspect Home and then inspect Checkout. The CLI rejected completion after the documents alone and again before the final screen check. Each mission verified with all five checks. Changing the HTML after the two live exercises reopened interaction and both screen criteria while retaining the document checks and the answered questions. These are synthetic functional checks, not a human design review or a distribution qualification.

## TC-04 attention and control

2027-01-01 · Linux x64, Node 24.21.0. See [attention commands](docs/CLI.md#attention-and-control) and [TC-04](docs/SPEC.md#tc-04). The views are explicit local snapshots. Coaching here is a deterministic hint tied to a check. Prompt analysis and continuous operation remain separate stories.

- **Development with Tak.** The scoped mission used four Vitest checks covering control, attention, timing and the existing repair loop. The first deadline, withdrawal and in-flight timeout assertions failed before implementation. Missing views, dismissal, timing and command handling each failed focused tests. Supervised decisions initially lacked an explicit review marker.
- **Adversarial review.** A single compaction produced three resumption rows. The regression now preserves all three request and event IDs on one decision. A running recheck previously suggested correction from a prior failure. It now exposes the pending receipt and retry boundary. A concurrent withdrawal at the final capability refresh produced no launch or attempt. Tests also cover denial, expiry after restart, overlap, missing coverage, project isolation and independent authorized work.
- **Host boundary.** At 7c6f9a1, two tool-free synthetic native review runs in a temporary project, one via aclaude and one via Codex. After child launch the operator paused each mission from another process. Both stopped before the second dispatch. Each reopened with one unknown attempt, stop requested and reconciliation first. This proves local fencing. There was no terminal receipt proving remote cancellation or model execution. Deadline and last-refresh races use controlled hosts.
- **Consented demo baseline.** The harness timed a fresh `tk attention coach` subprocess including startup, JSON decoding and row selection after each pause, then reviewed and recorded each interval under `demo`. Wall clock samples were 104 ms and 109 ms respectively. These are synthetic walkthrough observations on the earlier build, with zero verified demo missions. No personal monitoring, human effort ratio, performance conclusion or productivity comparison.
- **Local qualification.** At 0a25144 the four development criteria verified again on current file identities and the mission closed. `node scripts/verify-upgrade.mjs PREVIOUS .` against compiled d455142 passed forced rollback and retry from schema 13 to 14. An initial concurrent quality run hit the 65-second release verification timeout with 352 other tests passing. See the pull request for the final full run.

## TC-05 prompt intelligence and realignment

2027-01-01 · Linux x64, Node 24.21.0. [TC-05](docs/SPEC.md#tc-05) passed within the [CLI boundaries](docs/CLI.md#prompt-intelligence-and-realignment). The development mission verified four scoped Vitest checks at 79fcaae. Assessment fingerprint `4b18bd3e70d6a17205bc2d61cd5093b9a215b84ca18c1e2f95df85b99247b058` covers source, migrations, tests and package manifests. See the pull request for final package and CI results.

- **Local coaching.** Missing history, draft suggestions, window, inference and CLI handling failed focused tests before implementation. The initial reminders did not distinguish an earlier open request. Tests in `tests/prompt-*.test.ts` cover a repeated correction with a contrasting example, unresolved delegated work, draft-only acceptance, edits, refusal, mute, revocation and offline reminders. Matching is literal. A mission association cannot prove causality.
- **Adversarial replay.** Tests in `tests/realignment.test.ts` and `tests/isolated.test.ts` exercise steering during a pending turn followed by simulated compact hooks with two sessions, isolated inference, stale grants, duplicate delivery, denial, forgotten corrections, unsupported routing and quota failure. Reproduced three defects. A new unlabelled turn allowed late suggestions, a forked correction remained eligible and stale pending authority prevented fresh approval. Fixed at a71f752. The withdrawal test failed before ae52d8e. Additional tests verify revocation before launch and before return, and rejection of a manual edit.
- **Live observation.** Claude Code 2.1.358 via aclaude and Codex 0.180.0, synthetic project, temporary interactive profiles, tools disabled. After memory consent in C, each recorded prompts and replies. Codex required a discovery message. The operator tracked the form request, linked a confirmed mission, added a focus-ring correction and marked compaction explicitly. No native context reset or autonomous intent classification is claimed.
- **Live isolated operation.** At 8fe87ef and again at ae52d8e, `tk prompt infer` ran separately on each attached host. All four suggestions contained the corresponding synthetic marker. Each run required explicit review. No hook invoked inference.
- **Live delivery.** Both clients returned their respective markers on the next approved prompt and returned new markers after the fixes. Matching stops showed acknowledgment before explicit `request mark` resumption. Eleven calls total including discovery, seven interactive and four isolated. Markers demonstrate this walkthrough only. No ChatGPT connector or model-side token ceiling was demonstrated. The operator still selects steering, reviews sends and confirms resumption. No background daemon or automatic tool execution.

## 2027-01-01 · Relay site and visual identity

The token expiry simulation now covers prompt review, steering, limits, recovery and evidence alongside session handoff. The brand kit includes reusable SVGs and PNGs. No changes to product requirements, runtime or release gates.

The new artwork test initially failed on a missing SVG. The page test failed on the missing interrupt control in the previous page. The TypeScript build and all three site and brand tests passed after implementation. Local Playwright exercised interruption, compaction, transfer, editing, reset, six workflow examples and the kit at 320, 390, 640, 762, 850, 1024 and 1440 px. The simulation makes no model calls.

## 2027-01-01 · Mission and compaction plan

The owner approved the [scope freeze](docs/SPEC.md#task-companion). The Linux preview at 5de1069 still has a singular goal in src/domain/intent.ts. On a compact session start, src/application/interactive.ts invalidates prior context and returns without immediate injection. TC-05 remains qualified only within its recorded boundaries.

The local documentation check initially found 45 stories against the revised expectation of 49. After synchronizing the plan, relative links and anchors resolved, all 49 story IDs were unique, the 16 companion dependency lists matched in order and all 46 baseline checks matched 5de1069 verbatim. No runtime change or live host qualification.

## 2027-01-01 · Trunk migration

The merge of 4ecd42e and 9daefbb resolved the README conflict with the approved Relay text and logo. The resulting tree matched 9daefbb. The previous source promotion records above are historical. Use the [trunk workflow](docs/MAINTENANCE.md#trunk-based-development) going forward.

The new workflow and Pages link checks failed on the old branch targets. The rehearsal test failed on an exact trunk checkout because the script required an extra commit. Targeted Vitest suites passed after correction, including rejection of older, newer and dirty checkouts. No release approval or live host qualification is implied.

## 2027-01-01 · Public mission walkthrough

The previous favicon failed the transparent-mark check and the previous illustration required user input. After the changes, six site and brand tests passed. A browser check caught an incorrect final status index. After correction, Chromium followed all seven scenes and the loop at seven widths from 320 to 1440 px, checked both passing results, reduced motion, the six workflow examples and favicon alpha. This is a scripted illustration of the target workflow. It supplies no evidence of live host support.

## 2027-01-01 · Session observer and prompt loss

The owner approved TC-13 and TC-14 and allowed local session logs to be read. This change adds the plan and the [session observer](benchmarks/observer/README.md). No runtime change in `src/`.

- **Prompt loss, reproduced at 2369e29.** With the built `SqliteMemory` on an in-memory database, two different prompts ingested with the same turn identifier left only the first. The second call returned `undefined`. The unique key on generation, source, turn and field ignores it. NOT RUN: whether Claude Code or Codex calls the prompt hook for a steer, and with which identifier. The Codex documentation does not say.
- **Counts from two long Codex sessions of the owner.** 226 received messages, 73 of them during a turn that already had a prompt, with the same turn identifier in the log. None was a literal repeat, so the current repeated-correction match would not have fired. The memory filter would empty 27 of 151 final replies, 26 of them over 8 KiB. No message content is kept here.
- **Compaction without Tak.** Five automatic continuations on Codex CLI 0.180.0 started their first action 4 to 6 seconds after the reset, without a new prompt. Retention of obligations was not measured.
- **Observer.** 31 Python tests pass and run through `tests/observer.test.ts`. A replay of seven real sessions gave the same token totals before and after the review fixes. One independent review found defects that were then fixed. The fixes had no second independent review. Claude Code logs are not supported yet.
