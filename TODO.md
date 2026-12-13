# Tak — Build backlog

This is the sole live work queue and source of story status. The acceptance criteria, stable story plan and closure requirements are in [docs/SPEC.md](docs/SPEC.md); observed verification evidence is in [PROGRESS.md](PROGRESS.md). Update this queue when blockers or story status change; do not maintain a duplicate roadmap or status list.

Status: IL-01 is in progress. The Node.js minimum-version incompatibility is resolved at >=22.20.0; real-host turn/resume verification remains blocked because Claude Code and Codex are not installed. Later stories remain open and unstarted behind their listed dependencies. No story is closed.

| ID | Work | Start blockers | Status |
|---|---|---|---|
| IL-01 | [Bootstrap and reference-host capability path](docs/SPEC.md#il-01--bootstrap-and-reference-host-capability-path) | — | In progress |
| IL-02 | [Mission, intent and mandate](docs/SPEC.md#il-02--mission-intent-and-mandate) | IL-01 | Open |
| IL-03 | [Local control and access](docs/SPEC.md#il-03--local-control-and-access) | IL-01 IL-02 | Open |
| IL-04 | [Context and inference](docs/SPEC.md#il-04--context-and-inference) | IL-02 IL-03 | Open |
| IL-05 | [Observations and alignment](docs/SPEC.md#il-05--observations-and-alignment) | IL-02 IL-03 IL-04 | Open |
| IL-06 | [Proof-driven verification](docs/SPEC.md#il-06--proof-driven-verification) | IL-02 IL-03 IL-05 | Open |
| IL-07 | [Bounded continuation and stop](docs/SPEC.md#il-07--bounded-continuation-and-stop) | IL-03 IL-04 IL-05 IL-06 | Open |
| IL-08 | [Interruption and reconciliation](docs/SPEC.md#il-08--interruption-and-reconciliation) | IL-07 | Open |
| IL-09 | [Selective recovery](docs/SPEC.md#il-09--selective-recovery) | IL-04 IL-06 IL-08 | Open |
| IL-10 | [Release verification and packaging](docs/SPEC.md#il-10--release-verification-and-packaging) | IL-01 IL-02 IL-03 IL-04 IL-05 IL-06 IL-07 IL-08 IL-09 | Open |

Start with IL-01. Do not close IL-10 until actual required acceptance checks pass.
