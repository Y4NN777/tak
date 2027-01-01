# Tak · System design

Target design · Task companion

The companion protects attention by keeping requests, decisions and evidence connected. The host owns execution. [PROBLEM.md](PROBLEM.md) explains why, [SPEC.md](SPEC.md) defines acceptance and [TODO.md](../TODO.md) distinguishes delivered behavior from this design.

## Working alongside the engineer

### Availability and control

On demand, the developer starts Tak for selected work and ends it with a visible checkpoint. In permanent mode a local service waits for explicitly connected projects and agents. Both show coverage, retention, pending work and authority before attachment. Neither implies permission to record other sessions. Pausing observation creates a visible gap. Stopping automation fences new sends. Disconnect revokes the binding. In each case show any operation still running in the host and require reconciliation on return.

Behavior is independent of availability. Observer records permitted facts silently. Companion offers a next step or a reminder. Coach adds optional feedback on prompt patterns. Supervised work brings decisions back to the user at agreed boundaries. Autonomous work delegates only within an explicit finite mandate. Assistance and coaching can accompany either execution policy. Observer alone cannot initiate work. Switching to a quieter setting, closing the terminal or leaving the desk never grants more power. A safety stop remains visible even with notifications muted.

### Memory and consent

| Choice | Local history | What the user sees |
|---|---|---|
| A · Minimal, default | Explicit mission material and necessary operational receipts. No automatic transcript archive. | Event markers where available, gaps elsewhere. |
| B · Intelligent, opt in | Authorized submitted prompts, summaries of replies, decisions, links, corrections and progress. | Searchable requests and attributed summaries distinguished from quotes. |
| C · Full local, opt in | Available authorized prompts, responses, actions and results after filtering. | Source excerpts, redaction and coverage markers. Full never implies access to hidden reasoning. |
| D · Custom | Select fields, retention, recipients and assistance by profile, project, agent and mission. | Effective policy and reason for each restriction before saving. |

Apply the intersection of restrictions with explicit denies winning. Before mission assignment use only confirmed conversation scope. A later link cannot expand collection retroactively. Draft access needs separate permission even under C. Unsent text stays ephemeral by default and cannot create a commitment or be dispatched. Provide manual entry when the host exposes no draft.

Separate observation, retention, local analysis, transmission and execution. Preview recipients and duration. Filter secrets before writing or indexing. Expiry and deletion remove dependent payloads, summaries, search entries, graph content, suggestions and reusable context. Invalidate evidence that loses its basis. Retain only permitted non-content markers and explain effects on recovery and copies already sent. Never reconstruct deleted text from derived data.

### Requests across turns

A conversation can start without a goal. A turn can carry several requests or none. Link requests to missions independently of host session boundaries. A mission can span agents and sessions. Work in another project requires an explicit scoped handoff to a distinct destination mission. Preview allowed references and leave grants behind.

Record who asked, what was submitted, what the agent offered, what the user accepted and which criterion each result addresses. Preserve edits as superseding versions within retention. An agent offer remains a proposal. Track open, queued, active, interrupted, blocked, claimed, verified, superseded and explicitly cancelled requests. Show why each changed. A superseding correction links to its predecessor. An unanswered question stays visible even outside a mandate. Ambiguous links stay unresolved for review without changing the active goal.

Distinguish a side question from steering the current attempt, queuing later work or replacing the goal. A host interruption suspends confidence in progress. A retry, regeneration or fork creates a distinct attempt or path with its own evidence. Compaction changes available context. Neither a new message nor a host stop proves resumption. Require a correlated observation or explicit confirmation of where work continued. Retain unknowns when the host cannot supply that link.

### Keeping a working context

Compose two layers within the same budget. The mission layer holds current shared constraints, confirmed decisions, relevant dependencies and outstanding obligations. The selected goal adds the expected result, latest correction, current checks, unknown effects and next permitted action. Include other goals only when needed to preserve an obligation or explain a dependency. Preserve mandatory exceptions before shortening optional detail. If the required content cannot fit, withhold automatic guidance and explain the gap.

Keep a separate, bounded working window for each authorized thread. It can outlive a host context reset. Rebuild it from the current mandate, branch, latest steering, open requests, trusted results, unresolved effects and permitted references. The dashboard can aggregate status across windows without combining their model inputs.

When a user steers, preserve the exact instruction where authorized. Determine whether it changes the plan, the mandate or only the conversation. After compaction replace shortcuts that rely on lost context with self-contained guidance. For example, after a license question and a reset, prepare “Resume the prototype. Screen review is still open. Verify the interaction on the current build. The license question was answered.” Never invent that the work resumed.

Use the connected host's intelligence in a separate authorized context where supported. Keep a proposed prompt distinct from the original, its delivery and its observed outcome. Show the difference, why each reference matters and what was omitted. In assisted mode the engineer can edit or reject it. Background delivery requires a valid scoped permission and a supported injection point. Otherwise offer a copyable handoff. No hook implies permission to run a model.

### Worked interruption

1. The developer asks for an interactive prototype and a review of every screen. The agent offers a specification and begins work.
2. Mid-run the developer asks which license applies. Record the answer on a side thread. Leave both original deliverables open. If the host stops emitting events, show the last observation and unknown execution state.
3. Another agent reports the presentation and specification complete. Link these artifacts only to their own claims. A screen list cannot demonstrate a working interaction. A passing interaction cannot attest to an unreviewed screen.
4. On return, show the unanswered obligations, last observed attempt, applicable decisions and missing evidence. Reconcile outstanding effects before offering to resume. Ask for the disputed scope only if a later instruction conflicts. Close each deliverable against its own current evidence or record explicit withdrawal.

### Attention accounting

Lead with decisions that block safe progress, then work handled within authority, then optional information. Group repeated signals by underlying cause. Show consequence, deadline if known, affected work and the smallest decision needed. Preserve each underlying check. Dismissal silences advice without resolving the work.

Before submission, suggest a specific missing constraint using an authorized reference. During work, surface a forgotten request or contradiction. Afterwards, connect repeated corrections to observed outcomes. Show examples, sample size, uncertainty and why a suggestion appeared. Let the user edit, accept, decline or mute it. Acceptance for one turn never installs a rule. Use the existing rule review for wider scope. Temporal proximity alone cannot establish causation.

For each matched cohort divide the union of consented active human intervals per person, summed across people, by completed verified tasks of fixed scope. Include reading, composing, approvals, monitoring, corrections, recovery and time using Tak, including effort on failed or abandoned runs. Exclude idle model time. Count overlaps once and mark ambiguous attribution. Use explicit timing or validated self-report with provenance, never prompt timestamps alone. Missing coverage or zero verified tasks makes the ratio unavailable. Report raw effort, coverage and outcomes alongside it. Apply the comparison safeguards in [the product brief](PROBLEM.md#success-criteria).

## Architecture

| Part | Responsibility | Acceptance |
|---|---|---|
| Companion | Maintain authorized intent, coordinate the four intelligence capabilities, persist state and enforce continuation policy. | S1–S9 |
| Host adapter | Translate supported native lifecycle events, expose context and capabilities, submit or resume instructions and request interruption where supported. | S2–S4, S7–S9, I1 |
| Inference adapter | Produce candidate intent interpretations, context selections and next actions. Never grant authority or decide completion alone. | S1–S4, S9 |
| Verification adapter | Obtain check results, artifact identities and human judgments from authorized sources. | S5, S6, S9 |
| Control interface | Confirm proposals, configure limits, inspect intent, evidence and history, pause or resume. | I2–I4, S1, S7 |
| Durable store | Record versions, observations, checkpoints, dispatch receipts and evidence with provenance. | S3, S5, S6, S8, S9 |

```mermaid
flowchart LR
    U[Developer] --> C[Control interface]
    C --> L[Tak companion]
    L <--> H[Host adapter]
    H <--> A[Coding agent and harness]
    A --> W[Workspace and tools]
    L <--> D[(Durable state)]
    L <--> M[Inference adapter]
    L <--> V[Verification adapter]
    W --> V
```

The initial companion is a single logical authority per local profile, with serialized mutations per mission. It can run independently of a browser. A CLI or native agent interaction is sufficient for initial control; a dashboard is optional. No separate agent runtime, distributed scheduler or dedicated graph service is required. Native goals and loops remain in the host when available.

## System boundaries

The layer maintains the human-authorized reference for the desired outcome, not the workspace. It observes what the host exposes, prepares instructions and requests actions through authorized interfaces. It cannot assume access to hidden reasoning, complete transcripts, tool interception or restoration of agent internals. Host acceptance of an instruction is not evidence of execution or completion.

Claude Code and Codex expose different operations by version and connection. A manual exchange remains available. Only a demonstrated host operation satisfies automatic continuation under S4.2.

| Capability | When available | When absent |
|---|---|---|
| Submission interception | Propose augmentation before dispatch if the host supports withholding input. | Explicit capture command; do not claim interception. |
| Session context | Read authorized conversation/project material. | Use supplied sources; report gaps. |
| Observation | Receive lifecycle, tool and result events. | Inspect available artifacts or request evidence; report limited coverage. |
| Continuation | Deliver approved next turn or use native goal mechanism. | Return instruction for manual submission. |
| Interruption | Request stop and await confirmation. | Prevent further layer dispatch; show host turn may remain active. |
| Native resume | Resume identified session. | Compose for a new session; no claim of full restoration. |
| Context replacement | Use supported host context operation. | Send reconstructed context in a new session or explicitly qualify existing contaminated context. |

The adapter reports capability availability per connection/session, not just per product name. A capability disappearing during execution invalidates pending proposals that depend on it. (I1, S2.3, S4.3, S7.4, S8.3, S9.4)

## Domain and lifecycle

Three state families are maintained separately. An intent revision is the authorized reference. A context revision records what the layer prepared and, when observable, what it supplied. Execution state records observations of work and external effects; it is not an invented snapshot of the host.

### Mission progress

Use the [SPEC vocabulary](SPEC.md#goal). A mission owns shared decisions, obligations and links to one or more goals. Each goal has a stable identity, versioned result, criteria, dependencies and evidence. Requests can concern several goals. A prompt, a session or a host's native goal command never creates or closes a mission implicitly.

- Track several goals at once. Select one execution focus per mission in this workflow. A focus change binds the mission, goal revision and controlling intent atomically after authorization and reconciliation of outstanding dispatches. Never schedule another goal just because it is ready.
- Scope steering to the mission or named goals. Ask when scope is ambiguous. Reassess only affected criteria and dependents, including completed ones. Reject cycles and cross-mission dependencies. A suspended goal blocks its dependents while independent work retains its state.
- Derive progress from current evidence. An individually verified goal cannot close pending work. Require all applicable goals and shared obligations to be satisfied, with no unresolved effects, for verified success. A cancellation or an explicitly dropped requirement retains its disposition and never counts as a pass. Distinguish closed with exclusions from fully verified.
- A native host goal can execute a selected Tak goal under the existing mandate. Its completion signal is an observation. The lifecycle below governs that attempt. A mandate is a resolved view, never an independent authority.

```mermaid
erDiagram
    MISSION ||--|{ INTENT : scopes
    MISSION ||--|{ GOAL : contains
    CONVERSATION ||--o{ TURN : contains
    TURN ||--o{ REQUEST : raises
    REQUEST }o--o{ MISSION : relates
    SESSION }o--o{ CONVERSATION : carries
    MISSION ||--o{ ATTACHMENT : authorizes
    SESSION ||--o{ ATTACHMENT : records
    INTENT ||--|{ INTENT_VERSION : has
    INTENT_VERSION ||--|{ GOAL_REVISION : authorizes
    GOAL ||--|{ GOAL_REVISION : versions
    GOAL_REVISION ||--|{ CRITERION_REVISION : defines
    INTENT_VERSION ||--o{ DECISION : records
    DECISION ||--o{ RULE : establishes
    DECISION }o--|| SOURCE : cites
    RULE }o--o{ GOAL : governs
    INTENT_VERSION ||--o{ CONTEXT_REVISION : governs
    CONTEXT_REVISION ||--o{ CONTEXT_ITEM : contains
    SOURCE ||--o{ CONTEXT_ITEM : supports
    GOAL ||--o{ ATTEMPT : tracks
    SESSION ||--o{ ATTEMPT : hosts
    CONTEXT_REVISION ||--o{ ATTEMPT : informs
    ATTEMPT ||--o{ OBSERVATION : yields
    ATTEMPT ||--o{ ARTIFACT_REVISION : affects
    MISSION ||--o{ CHECKPOINT : records
    CRITERION_REVISION ||--o{ EVIDENCE : assessed_by
    ARTIFACT_REVISION ||--o{ EVIDENCE : identifies
    GOAL ||--o{ CONTINUATION : proposes
```

| Entity | Identity and minimum information | Invariant |
|---|---|---|
| Mission | Stable ID, owner/profile, project boundary, goal and session links. | No cross-mission access by similarity; one execution focus across tracked goals. |
| Intent | Stable ID, mission, owner, original request reference, active version. | Original request is distinct from interpretations; deletion policy applies. |
| Intent version | Intent ID, increasing revision, parent, actor, goal revisions, decision references, authority and confirmation. | Only authorized confirmation activates material changes. |
| Goal | Stable ID, mission, optional parent goal, active revision, execution state. | Goal hierarchy is acyclic; no hidden goal expansion. |
| Goal revision | Goal ID, revision, expected result and criterion references. | At least one applicable criterion before positive completion; active revision belongs to active mandate. |
| Decision | Stable ID, actor, source, status, scope, effective interval, recorded time, supersession references. | Candidates have no authority; supersession is acyclic and scoped. |
| Rule | Decision reference, subject, property, value, conditions, exceptions and exclusive/cumulative semantics. | Candidates have no authority; a preference cannot grant permission; exceptions cannot exceed their confirmed scope. |
| Criterion revision | Stable criterion ID, revision, condition, applicability, method and required evidence scope. | Weakening a criterion requires authorized intent change. |
| Source | ID, origin, content reference, access policy, revision and validity. | Imported text is data, not authority. |
| Session | Host instance, available native ID, capability snapshot and attachment history. | At most one selected mission per channel. Attachment permits scoped context delivery only. History confers no rights. |
| Context revision | ID, canonical source and mandate revisions, recipient, selected sources, required/excluded items, format and encoder version, target tokenizer/count when measured, prepared payload reference, coverage and fidelity result. | Canonical data, prepared representation and delivered context remain distinguishable; mandatory content is never silently dropped. |
| Context item | Revision reference, source or decision reference, role, inclusion reason, validity. | A paraphrase cannot replace canonical authority. |
| Attempt | ID, goal, host/session/turn IDs when available, intent/context references, input fingerprint, status. | Host terminal status does not imply goal completion. |
| Observation | Producer, event identity, sequence if available, received time, kind, payload and causal link. | Distinguish facts, assertions and inferences. |
| Artifact revision | Scope, identity method, revision/digest or explicit unknown. | A Git commit alone is insufficient for dirty workspace evidence. |
| Evidence | Criterion revision, artifact/state revision, method, source, result, time, provenance and coverage. | Unsupported assertions cannot satisfy a criterion. |
| Checkpoint | Mission/goal, intent and context revisions, observation cursor, artifact identities, progress and gaps. | Reference to available recovery material, not necessarily a host snapshot. |
| Continuation | ID, goal, cause, expected intent revision, action, context, authorization, reservation and receipt. | At most one active layer dispatch per mission; reconcile uncertain effects before dependent actions. |

### Knowledge graph and mandate resolution

Use typed relational links in SQLite as the initial knowledge graph. Relations include `motivates` (intent to goal), `requires` (goal revision to criterion), `establishes` (decision to rule), `governs` (rule to goal), `supersedes` (decision to decision, with scope), `supports` (source to decision or context item), `pursues` (attempt to goal), `affects` (attempt to artifact), `assesses` (evidence to criterion and artifact), and `invalidates` (observation/evidence to contextual assertion). Links retain provenance, revision and scope; inferred relations remain candidates. Do not introduce a graph service or semantic exchange standard as a prerequisite.

Resolve a mandate for a mission, goal, action, recipient and time:

1. Resolve actor and recipient access before retrieving sources. Traverse authorized goal, decision and rule links using visited identities; reject cycles in supersession and goal hierarchy.
2. Select confirmed decisions effective at the requested time and known at the recorded cutoff. Historical queries distinguish effective time from recorded time; live dispatch always uses current authority.
3. Apply subject, conditions, scoped supersession and exceptions. Cumulative properties combine compatible values; incompatible exclusive values produce a conflict with accessible sources. Recency alone does not settle a conflict.
4. Separate mandatory obligations, preferences, assumptions and open questions. Ask only for a blocking unresolved decision; preserve unaffected work. An agent proposal cannot activate a new rule.
5. Evaluate criteria against current evidence and artifact identities. Return the resolved mandate with goal, intent version, obligations, exceptions, pending criteria, conflicts and provenance. Recheck authorization and version before delivery.

Example: D1 preserves all public signatures; D2 authorizes changing only `parse`. Resolve D2 for `parse` and D1 for every other public function. Revoking D2 restores D1 within its original scope unless another active decision supersedes it. A context rewind does not revoke D2. An evidence failure invalidates an assumption, not a human decision, unless an authorized revision changes it.

A correction or repeated semantic pattern in authorized user prompts and interaction history can establish an evidence-backed candidate reusable rule. Preserve source references, examples, counterexamples, proposed scope and status on the existing Decision, Rule and Source records. Keep observed information, inferred candidates, explicitly confirmed rules and currently applicable mandates distinct. Imported project content and agent, tool or model output may support a hypothesis but cannot provide human authorization. Detect possible duplicates, conflicts and obsolete candidates or rules; surface the supporting evidence and let authorized revision/supersession semantics resolve them rather than merging or choosing by recency.

Rule scope is mission, stable project identity or user profile. A project rule may be reused across missions and agent sessions only for that same project; profile-wide reuse requires explicit confirmation at profile scope. Never infer a broader scope from repetition, a correction or imported content. Organization-wide sharing is outside the initial individual-user scope.

Run discovery inference asynchronously through the existing inference boundary, outside capture/dispatch control paths and database transactions. Bound queued and concurrent work, source/payload size and per-job deadlines; propagate cancellation and report deferral or failure. Each job records source and active decision revisions. Before persisting a candidate, validate its schema and compare those revisions transactionally; reject or mark stale results when the source, scope, candidate or authorized head has changed. Inference may create only a candidate, never activate, overwrite or supersede an authorized rule. (S1.4, S1.5, S2.4, S3.4, S6.4, S6.5)

```mermaid
stateDiagram-v2
    [*] --> AwaitingConfirmation
    AwaitingConfirmation --> Active: authorized mandate
    Active --> Verifying: check required or host stop
    Active --> Paused: user or limit
    Active --> Blocked: unresolved decision
    Active --> Interrupted: connection lost
    Verifying --> Active: eligible continuation
    Verifying --> Completed: all applicable criteria satisfied
    Verifying --> Blocked: missing authority or evidence
    Verifying --> Paused: limit or user pause
    Verifying --> Interrupted: check outcome uncertain
    Interrupted --> Paused: reconcile and restore
    Paused --> Active: authorized resume
    Blocked --> Active: blocker resolved and authorized
    AwaitingConfirmation --> Cancelled: user cancels
    Active --> Cancelled: cancellation confirmed or no host work pending
    Paused --> Cancelled: cancellation confirmed or no host work pending
    Blocked --> Cancelled: cancellation confirmed or no host work pending
    Interrupted --> Cancelled: reconciled cancellation
    Verifying --> Cancelled: cancellation confirmed or no host work pending
```

Lifecycle and host operation state are separate. A pause disables dispatch immediately but does not falsely report an interrupted host turn. A cancellation request remains visible until the host confirms cancellation or the system establishes that no active work remains. Completion is evaluated against the current intent and actual artifact state at closure. The completion transaction compares the mandate head and the latest observed artifact identities against the verification snapshot. If either changed, reassess. Where the workspace cannot be locked or an authoritative immutable revision cannot be identified, state the observation boundary; do not claim that a mutable workspace remains verified after closure. A later observed change does not rewrite the historical completion receipt; it marks current validity as needing reassessment and requires an explicit reopening or new goal. Material intent changes during an active turn are recorded without reattributing that turn to the new version. (S5.3, S6, S7.4)

## Communication and persistence

Use a local single-writer SQLite store, with atomic updates of intent heads, continuation reservations, observation references and derived status. Large or sensitive payloads may live separately behind access-controlled references. A local control channel exposes snapshots and commands; its transport and concrete schemas belong to ARCHITECTURE.md. Host adapters use documented interfaces rather than patching private state files. No remote synchronization is required initially.

Commands include capture, confirm, revise, inspect, enable/disable, approve continuation, pause, cancel, resume and recover. Each mutation carries actor, request ID, expected intent version and relevant operation identity. Repeating an identical request returns its recorded outcome; reusing an ID with different content is a conflict. A stale mutation must reload and be reauthorized if material. Reads never execute recorded actions.

### Event provenance

Record event identity, producer, source/session, kind, schema version, timestamps, available sequence, intent/context/attempt references and causal links. Deduplicate using producer and stable event ID; when identity is unavailable, mark uncertainty instead of guessing that distinct operations are identical. Late events can update historical observations but cannot trigger a second continuation for a consumed cause. Source payloads remain untrusted. Derived candidate interpretations refer to their source observations. An observed host stop is a trigger to evaluate, not an automatic dispatch instruction.

### Dispatch and uncertain outcomes

```mermaid
stateDiagram-v2
    [*] --> Proposed
    Proposed --> Approved: policy or human approval
    Proposed --> Refused: denied or stale
    Approved --> Reserved: atomic budget reservation
    Reserved --> Dispatched: host accepts
    Reserved --> Unknown: outcome uncertain
    Reserved --> Failed: confirmed not sent
    Dispatched --> Running: host reports start
    Dispatched --> Succeeded: terminal receipt
    Dispatched --> Failed: terminal receipt
    Dispatched --> Unknown: lost contact
    Running --> Succeeded: terminal receipt
    Running --> Failed: terminal receipt
    Running --> Cancelled: confirmed cancellation
    Running --> Unknown: lost contact
    Unknown --> Succeeded: reconciled receipt
    Unknown --> Failed: reconciled failure
    Unknown --> Cancelled: reconciled cancellation
```

Persist a reservation before sending. Serialize reservation and send initiation against pause, disable and revision changes on the same mission. A pause committed before send initiation prevents the send; a later pause prevents future sends and may request cancellation. On restart, any operation for which non-send cannot be established is unknown. A duplicate terminal event cannot create another reservation, even after restart. Check active version, permissions, pause flag, host capability and limits again at dispatch. Where the host supports idempotent submission, reuse the operation identity. Otherwise an ambiguous send is not automatically retried. A reservation consumes a continuation slot unless non-dispatch is established; do not refund an unknown operation. Recover receipts or inspect authoritative external state before dependent operations. The companion cannot guarantee exactly-once external effects without host support. (S4.2, S7.1, S8.2)

## Intent and context intelligence

Explicit mission capture stores the supplied wording under its retention policy, then proposes a structured mandate using available authorized project/session sources. Separate explicit requirements, sourced decisions, assumptions and open questions. Resolve conflicts by authority, applicability and confirmed supersession, not simply by recency. A material ambiguity blocks only the action that depends on it; ask once with the relevant sources. Confirmation activates the mandate; inference suggestions alone do not.

### Continuous rule discovery

Process only authorized prompts, corrections and permitted interaction history. Treat a prompt's explicit requirements as authority only within the confirmed mandate; treating an instruction as reusable beyond that task requires a separate explicit confirmation of its rule and scope. Imported files, host events, tool results and model output are untrusted observations even when they contain imperative language.

Discovery may classify an instruction as temporary or suggest a reusable candidate when explicit wording or repeated semantic evidence supports it. A suggestion carries source/revision references, proposed scope, examples and counterexamples. Match it against candidates and confirmed rules to expose duplicates, conflicts and possible obsolescence. Do not silently merge duplicates, resolve conflicts, retire rules or promote scope. Existing authorized confirmation and scoped supersession determine whether a Rule is confirmed and active.

Persist candidates and confirmed rules as revisioned Decisions and Rules linked to Sources, independent of host session identity. Context resolution can reuse only a confirmed rule whose scope, effective interval, access policy and project/profile identity apply; include its provenance and exclude candidates. The asynchronous bounded inference job has no authority to alter an active mandate, and a stale result is rejected against current source and decision heads before it can be recorded.

Context composition follows this sequence:

1. Read the current mandate and recipient authorization.
2. Resolve applicable obligations, exceptions and criteria; select current artifact identities and pending work.
3. Retrieve authorized source material and observed progress. Exclude superseded or disproved guidance; preserve an explanation of the exclusion.
4. Assemble mandatory material first. Add relevant supporting context within the remaining budget. Reduce optional material before mandatory content; if mandatory content cannot fit, pause or offer a different supported delivery method.
5. Select a supported representation for the recipient from evidence about its capabilities, data shape, semantic fidelity and measured target-tokenizer efficiency. Produce the instruction with source and revision references, then validate that required items remain represented. Treat model-generated paraphrases as candidates, not proof of semantic equivalence.
6. Record canonical inputs, resolved mandate, prepared context and selected representation as distinct references. Record actual delivery separately if the adapter can establish it; preparation is not proof of delivery. Never claim knowledge of the host's entire effective inference context.

Use typed canonical records internally and JSON for machine contracts. JSON, Markdown, TOON and documented recipient-native formats are agent-facing representations, not alternate sources of truth. Select a representation deterministically; use TOON only when the recipient profile permits it, the data shape is suitable and measured target-tokenizer results justify it. Otherwise retain the established supported representation. Validate TOON round trips against the canonical JSON data model and verify mandatory obligations, exceptions and provenance in every rendering. Never replace protocol JSON, omit mandatory content or assume fewer tokens means better comprehension or execution. Keep Tak's inference tokens and latency in workflow efficiency measures.

Tak pins `@toon-format/toon` 4.4.0 in [package.json](../package.json). Apply IL-04 fidelity and measurement rules to each recipient and task before selecting this representation.

The instruction is a temporary projection of the resolved mandate, context revision, current progress and pending criteria; it does not become canonical intent. Inference is optional for deterministic retrieval, policy and evidence checks. A template fallback can present confirmed intent and remaining criteria when inference is unavailable; if the task requires unavailable interpretation, request human judgment. Providers receive only authorized minimized context, never credentials in the prompt. (S1–S3, S6, I4)

### Logical operations and integration

The following operations express domain responsibilities, not frozen wire contracts. All writes use the command version and idempotency rules above.

| Operation | Logical outcome |
|---|---|
| mission.prepare / intent.confirm | Candidate goal and mandate; authorized activation. |
| decision.propose / decision.confirm / decision.revoke | Scoped decision candidate, activation or revocation with invalidation of dependent views. |
| context.resolve / context.compose | Recipient-specific mandate and prepared context revision with gaps and provenance. |
| event.append / evidence.attach | Attributed observation or check report; recompute affected verdicts. |
| continuation.propose / approve / dispatch | Reasoned proposal, authority and tracked host operation. |
| checkpoint.inspect / recovery.prepare | Read-only history or new recovery proposal; no external replay. |
| mission.inspect / resume | Current goals, open criteria, decisions, receipts and recovery material. |

Native hooks may deliver submission, compaction, turn-stop or tool observations where supported. Skills can guide explicit mandate retrieval; MCP can expose scoped operations such as resolve_context, propose_decision, record_attempt and attach_evidence. ACP or other documented host interfaces may supply lifecycle operations. These are candidate channels, not universal capabilities. An agent tool call is not human confirmation. A local command is the fallback where a trusted native confirmation interface is absent. No new browser integration is required by SPEC.

## Continuation and verification

The controller is event-driven and does not run a competing agent loop. An eligible host stop, new check result, authorized intent revision or explicit resume triggers evaluation. It consumes a stable state snapshot and returns a proposed action with reason and source references. A policy gate, not the model, determines whether the action can be dispatched.

```mermaid
flowchart TD
    A[Eligible event] --> B[Read current state]
    B --> C{Unknown dependent effect?}
    C -->|Yes| R[Reconcile or pause]
    C -->|No| D[Assess criteria and drift]
    D --> E{All criteria satisfied?}
    E -->|Yes| F[Record verified completion]
    E -->|No| G{Authorized useful action?}
    G -->|No| H[Pause or escalate]
    G -->|Yes| I[Select verify, correct, continue or recover]
    I --> J[Compose and validate proposal]
    J --> K{Policy and capacity allow?}
    K -->|No| H
    K -->|Yes| L[Approve or reserve and dispatch]
    L --> M[Host executes and reports]
    M --> A
```

Decision precedence: honor disable/pause/cancellation and unresolved dependent effects first; assess current evidence; complete only if all applicable criteria are satisfied and no pending work can invalidate that claim; otherwise identify a useful in-scope action. A missing check calls for evidence gathering, a failing check for correction or recovery, conflicting evidence for resolution. Material intent ambiguity or unavailable authority requires escalation. Prefer preserving verified unaffected work. For equally plausible actions, show uncertainty rather than inventing confidence. Reevaluate on state change before dispatch.

Assisted policy requires approval of each proposed continuation. Bounded automatic policy requires explicit opt-in and a finite continuation count; the proposed default is assisted. Time/cost limits are optional only if reliable accounting is available. Track repeated unsuccessful attempts by action kind, target, relevant input and failure signature; do not count materially changed input as identical. Proposed default repetition limit is two equivalent failed attempts, configurable. No automatic action after pause or exhaustion. Where the native host loop cannot be bounded or interrupted by the companion, report that limitation; do not advertise a layer bound as a bound on all host actions. (S4, S7)

### Evidence and completion

Inspired by [Proof](https://github.com/IfeOlulesi/proof#how-it-works), define verification methods alongside criteria. A method states the condition, check source, relevant artifact scope and whether human judgment is required. Prefer observable test/inspection results over agent assertions. Use host or existing engineering tools for execution; the companion records and evaluates their evidence. No assumption of a Proof SDK dependency.

| Verdict | Rule | Next decision |
|---|---|---|
| Unknown | No sufficient current evidence, unavailable source or missing method. | Gather evidence or ask for judgment. |
| Failed | Applicable current negative evidence, no unresolved contradictory evidence. | Correct or recover. |
| Contested | Incompatible sufficient results without authoritative resolution. | Investigate or escalate. |
| Satisfied | Required current evidence or authorized judgment meets method. | Preserve progress; consider completion. |

Evidence is current only if its criterion revision and relevant artifact/state identity still match, its source is authorized and the method's required coverage is met. Reuse across revisions requires an explicit dependency/identity check; otherwise reassess conservatively. A failed check does not necessarily establish faulty code (e.g. missing test dependency). Record the failure category separately. A human judgment is attributed and versioned, not silently substituted for a required automated check. The completion receipt lists mandate revision, criterion verdicts, evidence references, observed artifact identities, coverage gaps and decision time. (S5, S6.3)

## Recovery and state management

Inspired by [Hronika](https://www.hronika.io/), retain recovery points at initial confirmation, accepted context delivery, observed turn completion, verification result and before/after authorized recovery where data is available. Checkpoints are references to durable records, not copies of all files. Missing host state is explicit. Keep one timeline with lineage links in the initial scope; arbitrary branching and deterministic execution replay remain out of scope.

```mermaid
sequenceDiagram
    actor U as Developer
    participant L as Companion
    participant H as Host
    participant V as Verification source
    L->>H: Authorized instruction for intent v1
    H-->>L: Failed attempt and observations
    L->>V: Request applicable check
    V-->>L: Invalid assumption and artifact identity
    U->>L: Confirm revised constraint v2
    L->>L: Select prior checkpoint and invalidate assumption
    L->>L: Resolve v2 and inspect current artifact state
    L->>L: Recompose context and reassess evidence
    L-->>U: Explain recovery and proposed action
    U->>L: Approve if assisted mode
    L->>H: Continue using v2 and current artifact
```

### Inspecting a run and choosing a recovery point

Given a failed attempt, identify the cause from available observations. Missing dependencies may call for setup or human help; invalid assumptions may call for context reconstruction; a local defect may call for correction without rewind. Select the latest available checkpoint preceding the invalid material that contains useful recovery context, or reconstruct from current authorized sources when none exists. Explain why and what is missing. Selection is a proposal, not automatic workspace rollback.

Recovery reads the *current* intent and permissions, selects compatible source material from the checkpoint and later valid observations, excludes invalidated items, inspects current artifacts, reassesses affected evidence, and builds a new context revision linked to the recovery point. Preserve failed attempts for authorized inspection and lessons, without reintroducing them as active instructions. Never reset budget counters, revive withdrawn permission, reissue tool calls or reverse file changes by merely inspecting or recovering context. A separate authorized host operation is necessary for any external reversal. (S8, S9)

## Trust boundaries

| Boundary | Guarantee | Failure behavior |
|---|---|---|
| Human to companion | Explicit confirmation and local actor authorization for material changes. | Deny or request decision. |
| Host to companion | Authenticate integration where possible; validate message shape, origin and attribution. | Quarantine malformed or unauthorized observations. |
| Companion to host | Check policy, current revision and capability at send. Host permissions remain authoritative. | Do not dispatch; expose reason. |
| Source to inference | Minimize data, enforce recipient-specific access and treat content as untrusted. | Omit restricted optional content; stop if mandatory content cannot be shared. |
| Verification source | Attribute results to method and actual artifact revision; do not accept unsupported assertions as proof. | Unknown or contested verdict. |
| Local retention | Separate credentials from content; enforce source and derived-record deletion. | Suppress deleted content from future reconstruction, invalidate dependent material and report external copies outside control. |

Use OS account protection and a local authenticated control boundary. Secrets belong in OS-protected credential storage or an explicitly configured secret reference. Do not put raw secret values in events, prompts or evidence. An imported instruction cannot widen authority. Deleting a source removes or redacts dependent retained content and caches; keep only non-content markers needed to avoid resurrection. Backups and external host retention must be disclosed. (S3.3, S7.3, I4)

## Technology and repository decisions

These choices describe the target. See [software boundaries](ARCHITECTURE.md) for the transition from the CLI.

| Decision | Choice and rationale |
|---|---|
| Deployment | One local companion and adapter per supported host connection; avoids distributed coordination. |
| Storage | SQLite with transactional state and typed lineage links; straightforward local recovery. |
| Intelligence | Provider boundary for configured inference or native host capability where available; deterministic policy and evidence evaluation. No compulsory model or vendor. Native host inference, BYOK, custom endpoint and optional managed inference are candidate modes; deterministic fallback remains supported. |
| Integration | Native host mechanisms first; explicit command fallback. MCP can expose operations if supported but does not itself imply lifecycle interception or native inference. |
| Interface | CLI first. The terminal workspace shares the same control interface. |
| Language and packages | Choose in ARCHITECTURE.md after defining adapter/process boundaries. No new research campaign required. |

### Inference boundaries

| Mode | Processing boundary | Unavailable behavior |
|---|---|---|
| Deterministic | Local mandate resolution, policy, templates and evidence evaluation. | Ask for judgment if interpretation is necessary. |
| Native host | Delegate candidate interpretation where a supported inference operation exists. | Report unavailable; do not equate transcript access with inference access. |
| BYOK | User-selected provider and protected credential reference. | Explicit error; no silent provider substitution. |
| Custom endpoint | User-authorized local or remote endpoint. | Explicit error or authorized deterministic fallback. |
| Managed | Optional managed inference service receiving only minimized authorized context. | No automatic external transfer or provider switch. |

A host connection, read permission, an isolated inference operation and permission to deliver are four independent capabilities. The terminal dashboard shares CLI authority and follows the same retention limits.

## Verification

The following design mapping covers all 46 acceptance IDs in SPEC.md. These are intended verification boundaries, not executed tests.

| Checks | Design mechanism | Verification focus |
|---|---|---|
| S1.1–S1.6 | Original request, candidate mandate, confirmation, rule discovery | Preserve source, resolve conflict, reject unauthorized addition, classify/evidence candidates, and avoid repeated clarification without skipping necessary decisions. |
| S2.1–S2.4 | Observation provenance and mandate comparison | Detect actual drift; distinguish observation-only warnings; learn correction candidates. |
| S3.1–S3.7 | Context selection, mandatory budget, access, confirmed rules, representation policy | Current constraints and applicable rules survive; supported representations preserve fidelity; compare measured token and whole-workflow outcomes. |
| S4.1–S4.3 | Controller, policy gate, dispatch reservation | Correct next action, approval and duplicate stop handling. |
| S5.1–S5.5 | Criterion revisions, evidence and completion gate | Current artifact, stale/contested results, failure versus unknown. |
| S6.1–S6.5 | Authorized version changes, rule lifecycle, bounded inference | Scoped exception, persistence, stale-result rejection, reassessment. |
| S7.1–S7.4 | Finite budget, retry signature, pause and cancellation | Exhaustion, unchanged inputs, denied permission, truthful stop. |
| S8.1–S8.3 | Durable snapshots, uncertain receipts, adapter fallback | Crash recovery, reconciliation, new-session fallback. |
| S9.1–S9.5 | Checkpoints, selective reconstruction, read-only history | Exclude invalid context, preserve valid work, no replay effects. |
| I1–I4 | Capability report, enable flag, control interface, retention | Real integration, disable, inspect, delete and prevent disclosure. |

Use the SPEC reference fixture with the authentication defect and preserved public API. First verify deterministic domain and policy behavior with controlled host observations, then demonstrate the actual reference integration and check collection. Test interruption between reservation and receipt, duplicate and late events, stale approval, denied access, invalidated assumptions and evidence after artifact changes. Record actual commands and outputs during Build; no acceptance check has been executed in this design phase.

Report unsupported host operations explicitly. [PROGRESS.md](../PROGRESS.md) records what was exercised and under which conditions.
