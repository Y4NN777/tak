# Review instructions

This file guides agent-assisted code review regardless of provider. It also serves as the root `REVIEW.md` customization file for Claude Code Code Review. Keep general repository-agent guidance in [AGENTS.md](AGENTS.md); do not assume Claude Code Code Review reads `AGENTS.md` unless it is supplied through Claude Code's supported project-instruction mechanism. See [Customize Code Review](https://code.claude.com/docs/en/code-review-customize) for Claude-specific loading behavior.

## Important findings

Report an Important finding only when the changed code has a demonstrable path to a material correctness, authorization, security, data-loss, evidence-integrity or release failure. For each finding, cite the changed file and line and explain the concrete triggering condition and consequence.

For Tak, examine whether a change:

- grants authority from model, host or tool output instead of explicit human authorization;
- permits continuation outside finite budgets, scope or host permissions;
- loses provenance, accepts stale evidence, or claims completion without current required evidence;
- repeats an external action with an unknown outcome, or treats an unverified effect as successful;
- exposes credentials, private transcripts or restricted context;
- breaks a documented contract or claims a host capability that was not observed.

## Nits

Report at most five Nits per review. A Nit must identify a concrete, low-risk defect in the changed lines; do not use Nits for preferences, speculative future work or broad refactoring suggestions.

## Do not report

- Formatting, lint or type issues already detected by configured checks, unless the change bypasses or misconfigures those checks.
- Generated build output under `dist/` or installed dependencies under `node_modules/`.
- A missing implementation of an open story by itself. Report it only when the change claims that story or acceptance check is complete, misstates its status, or creates a concrete regression.
- A model assertion or reviewer assumption without an identifiable source path and evidence.

## Always check

- Changed trust boundaries, permission checks, authorization decisions and denial paths.
- Transaction boundaries, concurrent revisions, idempotency and recovery of uncertain operations.
- Whether evidence is tied to the current criterion and artifact state, and whether unsupported or missing host capabilities are reported honestly.
- Whether tests exercise the introduced behavior and relevant failure or denial case.

For Claude Code Code Review, this file does not prove that the service is enabled or that these instructions are active. Claude reads it from the pull request's base branch or default branch, not from the pull request's own changes; merge it first. Severity reductions, exclusions and Nit caps require the applicable branch protection described in the official documentation.

## Baseline review context

The following is the original static review record. Its findings are context for agent-assisted review, not live story status. Review changes touching these areas against [DESIGN.md](docs/DESIGN.md), [ARCHITECTURE.md](docs/ARCHITECTURE.md) and the applicable acceptance checks in [SPEC.md](docs/SPEC.md).

| Finding | Severity | Disposition |
|---|---|---|
| Single active goal per mission versus per-intent serialization/dispatch guard | High | Aligned mission-level serialization and active-goal binding in DESIGN and ARCHITECTURE. |
| Human authority could be confused with host or MCP identity; approvals lacked precise binding | High | Explicit trusted interactive boundary, scoped credentials and proposal digest binding. |
| Pause/version change racing with send; unknown reservation after crash | High | Defined send initiation ordering, conservative reconciliation and transactional active dispatch guard. |
| Completion check can race with a new mandate or mutable workspace | High | Recheck heads and observed artifact identities at commit; qualify coverage and mutability. |
| Command envelope applied expected intent to unrelated settings and historical events | Medium | Scope-specific versioning; historical attribution separate from authorization. |
| Host port omitted explicit context read/resume despite advertised capabilities | Medium | Added logical methods; unsupported behavior must be reported and tested. |
| Stale phase language in PROBLEM/SPEC/DESIGN | Low | Updated references and outstanding decisions. |
| Native automatic continuation and capability exposure unverified | Release blocker | IL-01 probes actual host; IL-07 and IL-10 require actual automatic continuation. Manual fallback is not a pass. |
| Mermaid and LikeC4 not compiled | Open | IL-10 includes pinned compiler checks; models retained unchanged, no rendering claim. |
| No implementation stories or closure evidence | Medium | Added the IL-01–IL-10 implementation plan to the single specification, plus the live queue, agent guidance and evidence log. |

Review decisions proposed in the baseline: one mission dispatch guard; template plus one configurable provider for initial build; ten work packages; Linux and TypeScript baseline retained. The original review added no acceptance IDs or product capability; its 36-check scope is historical. The current 46-check release scope is authoritative in [SPEC.md](docs/SPEC.md). The original review's source links were not independently revalidated, and exact host APIs and dependency versions remain open.

Native automatic continuation remains an evidence gate, and the diagrams have not yet been compiled; see [TODO.md](TODO.md) and [PROGRESS.md](PROGRESS.md) for current status and observed evidence. Do not report these known open items as newly introduced defects unless the change misstates or worsens them. This file is not a live status tracker.

Tak is the confirmed product name and `tk` is the CLI. This identity update does not change acceptance criteria. Product identity, implementation status and open questions remain governed by the product documents and live trackers, not by this historical review record.
