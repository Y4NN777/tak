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

- Work on a dedicated branch and do not push directly to `main`. Follow [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md) for branch, staging and commit rules.
- Use small, meaningful commits for coherent changes. Never bundle unrelated work or include pre-existing user changes. Do not add AI co-author trailers; disclose material AI assistance using [AI_USAGE.md](AI_USAGE.md).

## Product boundaries

Tak preserves human intent, composes relevant context, sustains authorized continuation, recovers selectively and verifies outcomes. The coding agent owns execution and its permissions. Do not build a competing agent runtime, a distributed scheduler, a standalone prompt converter or a universal rollback mechanism. A model suggestion is not human authorization or proof of completion.

## Build and verify

- Keep each change scoped to one story; link the story and acceptance IDs. Add a focused failing test, implement the change, and run relevant checks.
- Use fake hosts for deterministic tests and a real host for native capability claims. Do not claim a fixture demonstrates native continuation. Report unsupported capabilities and use the documented fallback without claiming full acceptance.
- Preserve human authorization, finite budgets, provenance, unknown effects and current artifact evidence. Keep credentials and private transcripts out of commits, logs and unauthorized model payloads. For a changed trust boundary, include a denial or failure test.
- Record observed commands, results, failures and checks not run in [PROGRESS.md](PROGRESS.md). Never mark a criterion passing without evidence.

Write public documentation in plain English. Use **Tak** as the product name and `tk` for the CLI executable. Use `tak.` for the wordmark. Check for CLI name collisions before installation and do not overwrite unrelated executables. Preserve the tagline exactly: **Your intent. Unbroken.** Explain project terms and cite accessible sources.
