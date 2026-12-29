# Tak — Build backlog

This is the sole live work queue and source of story status. The acceptance criteria, stable story plan and closure requirements are in [docs/SPEC.md](docs/SPEC.md); observed verification evidence is in [PROGRESS.md](PROGRESS.md). Update this queue when blockers or story status change; do not maintain a duplicate roadmap or status list.

Status: IL-01 verified on Linux with Claude Code 2.1.358 (I1). IL-02 implementation tested locally. IL-03 verified locally. IL-04 verified locally with paired Claude Code trials (see PROGRESS). IL-05 verified locally for the TypeScript reference path. IL-06 verified locally with Vitest and operator judgment fixtures. IL-07 verified on the tool-free Claude Code path. IL-08 verified locally. IL-09 verified locally. IL-10 verified for the Linux reference path.

| ID | Work | Start blockers | Status |
|---|---|---|---|
| IL-01 | [Bootstrap and reference-host capability path](docs/SPEC.md#il-01--bootstrap-and-reference-host-capability-path) | — | Verified |
| IL-02 | [Mission, intent and mandate](docs/SPEC.md#il-02--mission-intent-and-mandate) | IL-01 | Verified locally |
| IL-03 | [Local control and access](docs/SPEC.md#il-03--local-control-and-access) | IL-01 IL-02 | Verified locally |
| IL-04 | [Context and inference](docs/SPEC.md#il-04--context-and-inference) | IL-02 IL-03 | Verified |
| IL-05 | [Observations and alignment](docs/SPEC.md#il-05--observations-and-alignment) | IL-02 IL-03 IL-04 | Verified locally |
| IL-06 | [Proof-driven verification](docs/SPEC.md#il-06--proof-driven-verification) | IL-02 IL-03 IL-05 | Verified locally |
| IL-07 | [Bounded continuation and stop](docs/SPEC.md#il-07--bounded-continuation-and-stop) | IL-03 IL-04 IL-05 IL-06 | Verified |
| IL-08 | [Interruption and reconciliation](docs/SPEC.md#il-08--interruption-and-reconciliation) | IL-07 | Verified locally |
| IL-09 | [Selective recovery](docs/SPEC.md#il-09--selective-recovery) | IL-04 IL-06 IL-08 | Verified locally |
| IL-10 | [Release verification and packaging](docs/SPEC.md#il-10--release-verification-and-packaging) | IL-01 IL-02 IL-03 IL-04 IL-05 IL-06 IL-07 IL-08 IL-09 | Verified on Linux |
| P0-A | [Native CLI integration](docs/SPEC.md#p0-a--native-cli-integration) | IL-10 | Verified on Linux |
| P0-B | [Bounded tool use](docs/SPEC.md#p0-b--bounded-tool-use) | P0-A | Verified on Linux |
| P0-C | [Interactive Claude Code and Codex sessions](docs/SPEC.md#p0-c--interactive-claude-code-and-codex-sessions) | P0-A | Verified on Linux |
| P0-D | [Coordinated multi-file correction](docs/SPEC.md#p0-d--coordinated-multi-file-correction) | P0-B | Verified on Linux |

The initial implementation queue is complete for the documented reference path. Promotion to main and distribution are separate decisions.
