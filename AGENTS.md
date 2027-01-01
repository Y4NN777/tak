# Working on Tak

This file is the shared project guidance for coding agents. Tak is an intent-driven control layer for coding agents. **Your intent. Unbroken.**

## Start from the current work

- Read [TODO.md](TODO.md), [SPEC.md](docs/SPEC.md) and [PROGRESS.md](PROGRESS.md) before coding. Audit the existing repository against the baseline before assigning implementation status. Start with the first unblocked story whose acceptance evidence is missing.
- Use [PROBLEM.md](docs/PROBLEM.md) for product intent, [SPEC.md](docs/SPEC.md) for acceptance, [DESIGN.md](docs/DESIGN.md) for domain semantics and [ARCHITECTURE.md](docs/ARCHITECTURE.md) for software boundaries. Read root [REVIEW.md](REVIEW.md) for review instructions and baseline review context.
- Follow ETF Frame, Design, Build and Verify. Carry forward agreed decisions. Do not silently change requirements or expand scope. Keep the existing S1–S9, I1–I4 and IL-01–IL-10 identifiers stable.

## Documentation and evidence

- [docs/SPEC.md](docs/SPEC.md) is the single product and implementation specification: it owns acceptance criteria and the stable story/dependency plan. [TODO.md](TODO.md) is the sole live work queue and status source. [PROGRESS.md](PROGRESS.md) records observed commands, results, failures and limitations; it is not a second backlog. Update the queue and evidence together when implementation status changes.
- Do not add a separate implementation spec, roadmap or per-story status documents: the spec and live queue already serve those roles. Keep story status and evidence in [TODO.md](TODO.md) and [PROGRESS.md](PROGRESS.md); keep root [REVIEW.md](REVIEW.md) focused on review behavior and stable baseline context.
- For each material AI-assisted contribution, follow [AI_USAGE.md](AI_USAGE.md) and add one dated record under `docs/ai-usage/`. Record only work actually performed and evidence actually observed. Do not put credentials, private transcripts or other sensitive material in the record. The contributor does not close their own record.
- Keep product requirements and implementation sequencing in [docs/SPEC.md](docs/SPEC.md); do not copy acceptance criteria or story status into additional documents.

## Git workflow

- Use [trunk-based development](docs/MAINTENANCE.md#trunk-based-development). Start one short-lived branch from current origin/main. Open a reviewed PR into main. Never push to main directly or create a parallel integration branch.
- Run adversarial review and resolve findings. Require both Quality checks on the current PR before merging with a merge commit. Preserve atomic history. Confirm push CI and ancestry before pruning merged branches. Keep gh-pages for published site files only.
- Make a separate, meaningful commit for each coherent change. Use a short imperative subject and include the story ID when a change implements a story. Keep commits reviewable; do not combine unrelated stories or collapse independently verifiable changes into one catch-all commit.
- Inspect `git status` and the staged diff before committing. Stage only paths belonging to the current change; leave unrelated or pre-existing work untouched.
- Preserve existing commits. Do not amend or rewrite published history unless the project owner explicitly requests it.
- Use the configured human Git identity. Do not add AI `Co-authored-by` trailers; disclose material AI assistance using [AI_USAGE.md](AI_USAGE.md).
- Keep each pull request scoped to one story or a tightly coupled documentation correction. Link relevant story and acceptance IDs, state what changed, and report checks with their actual results. Do not claim acceptance from a review, fixture, model assertion or unexecuted check.

## Product boundaries

Tak preserves human intent, composes relevant context, sustains authorized continuation, recovers selectively and verifies outcomes. The coding agent owns execution and its permissions. Do not build a competing agent runtime, a distributed scheduler, a standalone prompt converter or a universal rollback mechanism. A model suggestion is not human authorization or proof of completion.

Evaluate the combined product across human interaction efficiency, information efficiency and execution effectiveness. These are outcome dimensions across the existing four intelligence capabilities, not additional runtime modules. Reduce avoidable repetition and irrelevant context without weakening authority, provenance, fidelity or necessary human approval.

## Build and verify

- Keep each change scoped to one story; link the story and acceptance IDs. Add a focused failing test, implement the change, and run relevant checks.
- Use fake hosts for deterministic tests and a real host for native capability claims. Do not claim a fixture demonstrates native continuation. Report unsupported capabilities and use the documented fallback without claiming full acceptance.
- Preserve human authorization, finite budgets, provenance, unknown effects and current artifact evidence. Keep credentials and private transcripts out of commits, logs and unauthorized model payloads. For a changed trust boundary, include a denial or failure test.
- Record observed commands, results, failures and checks not run in [PROGRESS.md](PROGRESS.md). Never mark a criterion passing without evidence.
- Before quantitative product targets or improvement claims, compare matched workflows and measure necessary versus avoidable user steering, mandatory-content fidelity, actual target-tokenizer usage and latency, verified task outcomes, rework and Tak's own inference overhead. Keep product-effectiveness evidence distinct from IPC and runtime benchmarks.

## Systems engineering

- Treat Tak as a long-lived, latency-sensitive control companion, not an agent execution runtime. The host owns execution; Tak owns authorized intent, durable control state and verification. Do not build a competing agent loop, broker or distributed scheduler.
- Keep runtime process and network operations asynchronous, cancellable and bounded. Give operations explicit deadlines, propagate `AbortSignal`, bound output and concurrency, classify failures, terminate child processes deliberately, cache host capability results with invalidation, and enforce a finite graceful-shutdown deadline. Do not start a subprocess for every capability read.
- Distinguish host detection, capabilities advertised by the host, and capabilities experimentally verified through authorized operations. CLI help is not proof of working capability. Run live probes only after explicit authorization and with valid credentials; report blockers honestly and preserve the manual fallback.
- Harden Unix IPC with bounded frames, idle and operation timeouts, concurrency limits, backpressure, disconnect handling and reliable cleanup. Test malformed and oversized requests, idle and concurrent clients, handler failures, disconnects and shutdown.
- Keep SQLite as the persistence technology. Use short transactions, foreign-key enforcement, bounded lock waits, migration integrity and crash-consistent durable transitions. Never hold a transaction while awaiting inference or an external process. Measure synchronous database work before considering worker isolation; do not trade correctness or durability for speed.
- Preserve event ordering and causal identity where available; deduplicate known events, apply backpressure to bounded queues, and retain unknown external effects until reconciled. Test cancellation, restart, recovery and failure paths, not only successful requests.
- Treat the proposed Linux performance budgets as provisional experiments, not acceptance claims or hard real-time guarantees: local IPC p95/p99 10/25 ms; event-loop delay p99 20 ms; companion startup 500 ms; idle RSS 80 MiB; idle CPU 1% of one core; initial soak 1 hour; zero acknowledged durable-event loss and duplicate recovery dispatches. Establish a reproducible baseline before optimization and record hardware, OS, Node.js version, workload, concurrency, sample count and methodology. Measure p50/p95/p99, throughput, CPU, RSS and event-loop delay; separate local overhead from inference and host execution. Avoid noisy absolute timing assertions in ordinary unit tests and profile before optimizing.

Write public documentation in plain English. Use **Tak** as the product name and `tk` for the CLI executable. Use `tak.` for the wordmark. Check for CLI name collisions before installation and do not overwrite unrelated executables. Preserve the tagline exactly: **Your intent. Unbroken.** Explain project terms and cite accessible sources.
