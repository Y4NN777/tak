# Tak · Build backlog

This is the sole live work queue and source of story status. The acceptance criteria, stable story plan and closure requirements are in [docs/SPEC.md](docs/SPEC.md); observed verification evidence is in [PROGRESS.md](PROGRESS.md). Update this queue when blockers or story status change; do not maintain a duplicate roadmap or status list.

## Resume here

Start with [TC-05A](docs/SPEC.md#tc-05a), first the existing single-goal data and mission progress, then host events. [TC-05 evidence](PROGRESS.md#tc-05-prompt-intelligence-and-realignment) covers reviewed guidance at a supported prompt boundary. It does not qualify proactive preparation or automatic mid-turn restoration.

Inside TC-05A, settle [prompts sent during a turn](docs/SPEC.md#tc-05a) early. The store currently drops the second one ([evidence](PROGRESS.md#2027-01-01--session-observer-and-prompt-loss)).

Follow the [frozen scope](docs/SPEC.md#task-companion), which includes TC-13 and TC-14 since 2027-01-01. No new feature intake.

## Task companion

Finish TC-05A through TC-05D in order. Remaining P1 work can overlap once its prerequisites hold. P2 qualifies the combined experience. Dependencies below mirror the SPEC.

| ID | Work | Priority | Start blockers | Status |
|---|---|---|---|---|
| TC-01 | [Observation and consent](docs/SPEC.md#tc-01) | P0 | P0-C | Verified on Linux |
| TC-02 | [Requests across sessions](docs/SPEC.md#tc-02) | P0 | TC-01, IL-02 | Verified on Linux |
| TC-03 | [Interruptions and branches](docs/SPEC.md#tc-03) | P0 | TC-02, IL-08, IL-09 | Verified on Linux |
| TC-04 | [Attention and control](docs/SPEC.md#tc-04) | P0 | TC-03, P1-A | Verified on Linux |
| TC-05 | [Prompt intelligence and background realignment](docs/SPEC.md#tc-05) | P1 | TC-04, IL-05 | Verified on Linux |
| TC-05A | [Mission tracking and native compaction events](docs/SPEC.md#tc-05a) | P0 | TC-05 | Next |
| TC-05B | [Continuous mission and goal context](docs/SPEC.md#tc-05b) | P0 | TC-05A | Planned |
| TC-05C | [Authorized continuation after compaction](docs/SPEC.md#tc-05c) | P0 | TC-05B | Planned |
| TC-05D | [Compaction fidelity and cost](docs/SPEC.md#tc-05d) | P0 | TC-05C | Planned |
| TC-06 | [Permanent and on-demand operation](docs/SPEC.md#tc-06) | P1 | TC-05D | Planned |
| TC-07 | [Live terminal workspace](docs/SPEC.md#tc-07) | P1 | TC-06 | Planned |
| TC-08 | [Readable first use](docs/SPEC.md#tc-08) | P1 | PKG-02, TC-05D | Planned |
| TC-09 | [Scoped verification](docs/SPEC.md#tc-09) | P1 | IL-06, P1-A, TC-05D | Planned |
| TC-10 | [Tak Context](docs/SPEC.md#tc-10) | P1 | TC-05D, P1-D | Planned |
| TC-11 | [Modular installation](docs/SPEC.md#tc-11) | P2 | TC-05, TC-06, TC-07, TC-08, TC-09, TC-10, PKG-06 | Planned |
| TC-12 | [Attention study](docs/SPEC.md#tc-12) | P2 | TC-11, P1-C, P1-D | Planned |
| TC-13 | [Local session logs](docs/SPEC.md#tc-13) | P1 | TC-01, TC-05A | Planned |
| TC-14 | [Prompt history and recurring corrections](docs/SPEC.md#tc-14) | P1 | TC-13 | Planned |

## Release work in parallel

Keep the independent walkthrough open. Review release scope before selecting another candidate. The companion plan does not require every optional module to ship with the preview.

- **REL-03 · Collect the independent walkthrough.** Give a developer new to Tak the [Linux kit](docs/MAINTENANCE.md#build-local-release-artifacts). Ask them to follow START_HERE.md, try the manual handoff and return [FEEDBACK.md](docs/FEEDBACK.md) privately. Record the kit revision, result and each intervention in [PROGRESS](PROGRESS.md#2026-12-29--rel-03-candidate-walkthrough). Keep the [assisted trial](PROGRESS.md#assisted-linux-trial) and the agent rehearsal separate.
- **REL-04 · Qualify the distribution candidate.** The [live replay](PROGRESS.md#il-10-replay-on-the-replacement) covers the rehearsal archive. Its outstanding evidence is the human walkthrough and fresh [P1-B](docs/SPEC.md#p1-b--develop-tak-with-tak) and [P1-C](docs/SPEC.md#p1-c--measure-the-outcome) packaging runs. Before any release, select the exact source commit, follow the [rehearsal procedure](docs/MAINTENANCE.md#rehearse-a-release) and review every row against the new digest. Obtain separate approval for any live requests.
- **REL-05 → REL-08 · Distribution.** Once review passes, prepare the scoped npm dry run, then the Claude Code and Codex channels and the external beta. Follow the [authorization rules](docs/SPEC.md#proposed-release-decisions) separately for each channel. PKG-05 remains optional.

## Reference implementation

| ID | Work | Start blockers | Status |
|---|---|---|---|
| IL-01 | [Bootstrap and reference-host capability path](docs/SPEC.md#il-01--bootstrap-and-reference-host-capability-path) | None | Verified |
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

## Plugin delivery

See [REL-01](docs/SPEC.md#rel-01--ownership-and-licensing) for the approved distribution identity and license.

[Release decisions](docs/SPEC.md#proposed-release-decisions) govern external actions. The owner authorized the REL-04 rehearsal in parallel with REL-03. The human check still gates distribution.

| ID | Work | Priority | Start blockers | Status |
|---|---|---|---|---|
| P1-A | [Verified repair loop](docs/SPEC.md#p1-a--verified-repair-loop) | Critical | P0-D | Verified on Linux |
| P1-B | [Develop Tak with Tak](docs/SPEC.md#p1-b--develop-tak-with-tak) | Critical | P1-A, P0-C | Verified on Linux |
| P1-C | [Measure the outcome](docs/SPEC.md#p1-c--measure-the-outcome) | High | P1-B task selected | Measured on Linux |
| P1-D | [Reuse mission context across long sessions](docs/SPEC.md#p1-d--reuse-mission-context-across-long-sessions) | High | P0-C, P1-C | Measured on Linux |
| REL-01 | [Ownership and licensing](docs/SPEC.md#rel-01--ownership-and-licensing) | Critical | None | Verified |
| PKG-01 | [Shared release artifacts](docs/SPEC.md#pkg-01--shared-release-artifacts) | Critical | P1-A, REL-01, P1-B started | Verified on Linux |
| PKG-02 | [First use](docs/SPEC.md#pkg-02--first-use) | Critical | PKG-01 | Verified on Linux |
| PKG-03 | [Claude Code plugin](docs/SPEC.md#pkg-03--claude-code-plugin) | Critical | PKG-02, P0-C | Verified on Linux |
| PKG-04 | [Codex plugin](docs/SPEC.md#pkg-04--codex-plugin) | Critical | PKG-02, P0-C | Verified on Linux, ZIP tested locally |
| PKG-05 | [Optional MCP bridge](docs/SPEC.md#pkg-05--optional-mcp-bridge) | High | PKG-01 | Conditional |
| PKG-06 | [Upgrade and removal](docs/SPEC.md#pkg-06--upgrade-and-removal) | Critical | PKG-03, PKG-04 | Verified on Linux |
| PKG-07 | [Compatibility matrix](docs/SPEC.md#pkg-07--compatibility-matrix) | High | PKG-06 | Verified on Linux x64 |
| REL-02 | [Release review](docs/SPEC.md#rel-02--release-review) | Critical | PKG-06, REL-01 | Reviewed on Linux x64 |
| REL-03 | [Onboarding and support](docs/SPEC.md#rel-03--onboarding-and-support) | Critical | PKG-06 | Kit ready, awaiting independent human walkthrough |
| REL-04 | [Release automation](docs/SPEC.md#rel-04--release-automation) | Critical | P1-B, P1-C, PKG-07 for target platforms, REL-02, REL-03 | Automation and IL-10 replay verified, distribution gated |
| REL-05 | [npm](docs/SPEC.md#rel-05--npm) | Critical | REL-04 | Awaiting candidate review |
| REL-06 | [Claude Code distribution](docs/SPEC.md#rel-06--claude-code-distribution) | Critical | REL-04, REL-05 if required | Planned |
| REL-07 | [Codex distribution](docs/SPEC.md#rel-07--codex-distribution) | Critical | REL-04, REL-05 if required | Planned |
| REL-08 | [External beta](docs/SPEC.md#rel-08--external-beta) | High | REL-06 and REL-07 installable beta channels | Planned |
