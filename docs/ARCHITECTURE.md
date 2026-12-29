# Tak — Software architecture

Status: Design proposal, revision 3 · Tak

[PROBLEM.md](PROBLEM.md) establishes the need; [SPEC.md](SPEC.md) owns acceptance; [DESIGN.md](DESIGN.md) revision 4 owns the domain, mandate semantics and lifecycle. This document fixes software boundaries and implementation choices without changing those behaviors. [LikeC4 models](architecture/) describe the same system. Current story status and observed build evidence are maintained in [TODO.md](../TODO.md) and [PROGRESS.md](../PROGRESS.md); no product acceptance or real-host integration is claimed here.

## 1. System architecture

Tak uses a local modular monolith with small host adapters. A single companion owns the durable mission state for an OS profile. The coding agent owns its session, execution, workspace permissions and native goal loop. The layer contributes context, continuation decisions and evidence-based completion; it must not launch a second competing loop.

<!-- LikeC4 view: context -->
```mermaid
flowchart LR
    U[Developer] --> L[Tak]
    U --> H[Coding agent]
    L <--> H
    H --> W[Workspace and tools]
    L --> V[Verification sources]
    V --> W
    L --> P[Optional model provider]
```

| Boundary | Authority | Failure behavior |
|---|---|---|
| Companion | Mission, intent, goal, rule authority, context revisions, policy, evidence assessment and continuation receipts | Stop new dispatch when durable state is unavailable. |
| Agent host | Session, actual turn execution, native inference and permissions | Record gaps and uncertain effects; never fabricate completion or retry ambiguous work. |
| Workspace / CI | Actual artifact state and check outputs | Unknown or stale evidence until revision and method are established. |
| Model provider | Candidate interpretations and instructions | Use authorized template fallback or ask for judgment; no silent provider switching. |
| Human | Confirmation, material intent changes, authorization and stop decisions | Block only dependent actions where a decision is absent. |

Initial deployment: one Linux workstation, one local profile, one active goal per mission, Claude Code as proposed reference integration. Codex follows the same port. This is not a remote service or multi-agent scheduler. A command interface is sufficient; a future local dashboard uses the same authenticated control channel. No Chrome or web converter is required by SPEC.

## 2. Software architecture

### Component boundaries

Use TypeScript on Node.js as the selected local baseline; it provides a straightforward JSON/MCP integration path and is sufficient for an I/O-bound local companion. Use strict types, runtime validation and explicit dependencies. Do not install a graph database, message broker or agent framework to implement the initial scope.

<!-- LikeC4 view: components -->
```mermaid
flowchart TD
    CLI[CLI / native bridge] --> API[Control gateway]
    Host[Host integration] --> API
    subgraph Core[Tak companion process]
        API --> Access[Access and configuration]
        API --> Mission[Mission and intent]
        API --> Loop[Continuation controller]
        API --> Verify[Verification]
        API --> Recovery[Recovery]
        Loop --> Mission
        Loop --> Compose[Context composition and representation selection]
        Loop --> Verify
        Loop --> Policy[Continuation policy]
        Loop --> Recovery
        Loop --> Dispatch[Dispatch coordinator]
        Recovery --> Compose
        Recovery --> Verify
        Compose --> Mission
        Compose --> Knowledge[Knowledge and mandate]
        Mission --> Knowledge
        Compose --> Infer[Inference adapter]
        Verify --> Checks[Verification adapter]
        Dispatch --> Adapter[Host adapter]
        Mission --> Store[Persistence]
        Knowledge --> Store
        Verify --> Store
        Loop --> Store
        Recovery --> Store
        Dispatch --> Store
        Access --> Store
    end
    Store --> DB[(SQLite)]
    Adapter --> Host
```

| Module | Owns | Permitted dependencies |
|---|---|---|
| Control gateway | Local transport, schema validation, command routing, attributed event ingress | Access, mission, continuation, verification, recovery, read projections |
| Access and configuration | Principal, mission grants, provider settings and credential references | Persistence, OS credential boundary |
| Mission and intent | Mission, intent and goal revisions, decisions, rules, confirmation, lifecycle commands | Access, knowledge, persistence |
| Knowledge and mandate | Typed graph traversal, evidence-backed candidate status, scoped supersession, temporal applicability, conflicts, mandate projection | Pure domain rules, persistence |
| Context composition | Required/optional selection, provenance, budget, confirmed scoped-rule reuse, deterministic recipient-format selection, fidelity validation, prepared revision | Access, mission, knowledge, inference port, persistence |
| Continuation controller | Event evaluation, deduplication of causes, next-action proposals, completion or escalation coordination | Mission, composition, verification, recovery, policy, dispatch, persistence |
| Continuation policy | Pure decision over current grants, scope, limits, approvals, capability and pause state | Domain types only |
| Dispatch coordinator | Durable reservations, send boundary, receipt reconciliation and cancellation request | Policy, host port, persistence |
| Verification | Criterion applicability, evidence attribution, freshness, conflict, verdict and completion receipt construction | Access, verification port, persistence |
| Recovery | Checkpoint selection, invalidation, current-authority reconstruction, evidence reassessment | Mission, composition, verification, persistence |
| Persistence | Migrations, transactional repositories, event journal, payload references, read projections | SQLite and filesystem only |
| Host / inference / verification adapters | Concrete external I/O behind ports; capability declaration and result normalization | SDKs, validated contracts; no direct domain writes |

Domain functions must be testable without a model, host or database. Use cases own authorization and transaction decisions. Persistence does not decide business policy. Ports belong to the consuming use cases. Adapters may report observations but may not activate an intent, override a policy or declare a goal complete. The controller routes final transitions through Mission; Verification produces a verdict, not a new intent version. Read projections are derived, not a second source of truth.

Rule discovery is part of the existing Mission, Knowledge and Composition use cases, not a separate memory platform or service. The existing Decision, Rule and Source records distinguish observed evidence, inferred candidates, explicitly confirmed rules and rules active in a resolved mandate. Mission/project/profile scope and source provenance are durable; project rules can cross missions only for the same stable project identity, and profile-wide rules require explicit profile-scope authorization. Imported text and agent, tool or model output never grant authority.

### Code organization

```text
src/
  domain/          # entities, lifecycle, rules, evidence, pure policy
  application/     # mission, knowledge, composition, continuation,
                   # dispatch, verification, recovery, access
  ports/           # host, inference, verification, clock, credentials
  adapters/
    host/          # Claude Code, Codex and manual fallback
    inference/     # template, native delegate, BYOK, custom
    verification/ # artifact identity and check receipts
    storage/      # SQLite, migrations, transactions
  transport/      # local IPC, validated command/event envelopes, MCP bridge
  cli/            # operator and user control
  main.ts         # composition root; starts the companion
integrations/     # host manifests, hooks and skills
migrations/
tests/            # domain, storage, contracts, integration, acceptance
```

Package as one executable entry point (`tk`) plus integration assets. Check for an existing executable with that name before installation; never overwrite an unrelated command. Keep one package initially. Internal modules need not become separate published libraries. Domain imports no transport or SDK; application imports domain and ports; adapters implement ports; main wires them together. Enforce direction with lint/import rules and unit tests.

## 3. Contracts and data ownership

The following are logical TypeScript contracts proposed for implementation. Concrete schemas and exact package versions can be finalized in Build without changing the SPEC. IDs are opaque, revisions are monotonic within the owning aggregate, timestamps are UTC, and messages are versioned JSON. Unknown is distinct from false, failed or absent.

```typescript
type Ref = { id: string; revision: number };
type Command<T> = {
  schemaVersion: 1; requestId: string; missionId: string;
  expectedIntent: Ref; payload: T;
};
type Actor = { principalId: string; kind: 'human' | 'host' | 'service' };
type Receipt = { requestId: string; status: 'accepted' | 'rejected' | 'unknown';
  code?: string; resultingIntent?: Ref; operationId?: string };
type Observation = {
  schemaVersion: 1; producerId: string; eventId?: string; sessionId: string;
  sequence?: number; observedAt?: string; receivedAt: string;
  kind: string; attemptId?: string; intent?: Ref; context?: Ref;
  causeId?: string; payloadRef: string;
};
type HostCapabilities = {
  observe: boolean; readContext: boolean; interceptSubmission: boolean;
  submitTurn: boolean; resume: boolean; stop: boolean;
  replaceContext: boolean; nativeInference: boolean; idempotentSubmit: boolean;
};
type RecipientFormat = 'json' | 'markdown' | 'toon' | 'host-native';
type ContextRevision = {
  mandate: Ref; canonicalPayloadRef: string; recipientId: string;
  representation: RecipientFormat;
  recipientSupport: 'configured' | 'advertised' | 'experimentally-verified';
  capabilityEvidenceRef?: string;
  encoderId?: string; encoderVersion?: string; tokenizerId?: string;
  measuredInputTokens?: number; measurementMethod?: string;
  fidelityCheck: 'passed' | 'failed' | 'not-run';
  preparedPayloadRef: string;
};
type Dispatch = { operationId: string; missionId: string; goalId: string; intent: Ref;
  context: Ref; sessionId: string; approvedProposalId: string };
interface HostPort {
  capabilities(sessionId: string): Promise<HostCapabilities>;
  readContext(sessionId: string): Promise<unknown>;
  resume(sessionId: string, command: Dispatch): Promise<Receipt>;
  submit(command: Dispatch): Promise<Receipt>;
  reconcile(operationId: string): Promise<Receipt>;
  requestStop(operationId: string): Promise<Receipt>;
}
interface InferencePort {
  propose(input: { task: 'interpret' | 'compose' | 'continue' | 'recover';
    authorizedContext: string; schemaId: string }, signal?: AbortSignal): Promise<unknown>;
}
```

An authenticated transport supplies Actor; a caller cannot assert human authority in the payload. Initial capture is a distinct operation without an existing expected intent; mission mutations require the applicable expected revision. Profile configuration, connection and deletion operations use their own scope-specific version or target identity, not an unrelated mission revision. Host observations carry the originating version, not a compare-and-swap requirement; historical events may be stored without authorizing a new action. A successful submit receipt acknowledges host acceptance only. Reconciliation returns unknown if a trustworthy answer cannot be established. Adapter capabilities must be refreshed at send and after reconnection. Native inference may use a separate delegated protocol rather than synchronous HTTP; implement only supported operations. Model output must pass runtime schemas and domain validation before being proposed.

ContextRevision identifies the resolved mandate, recipient, selected representation and prepared payload. Its format profile records whether recipient support is configured, advertised or experimentally verified; do not infer support from CLI help. Keep the prepared revision separate from the actual host-delivery receipt, and identify the tokenizer and measurement method for any token count. Failed fidelity validation cannot be dispatched as valid context.

| Logical operation | Owner | Output / restriction |
|---|---|---|
| mission.prepare, intent.confirm, intent.revise | Mission | Candidate then attributed authorized revision |
| decision.propose, decision.confirm, decision.revoke | Mission | Scoped rule change; no agent self-confirmation |
| context.resolve, context.compose | Knowledge / composition | Resolved mandate and context revision; recipient-specific |
| event.append, evidence.attach | Gateway / verification | Attributed record, reassessed verdict |
| continuation.propose, approve, dispatch | Controller / dispatch | Proposal, approval, durable operation receipt |
| checkpoint.inspect, recovery.prepare | Recovery | Read-only lineage or new proposal; no tool replay |
| mission.inspect, pause, cancel, resume, enable | Mission / controller | Snapshot or authorized lifecycle action |
| settings.read, settings.update, data.delete | Access / persistence | Redacted configuration, authorized mutation and purge |

Reject with stable categories such as UNAUTHORIZED, STALE_REVISION, CONFLICT, INVALID_INPUT, CAPABILITY_UNAVAILABLE, LIMIT_REACHED, INSUFFICIENT_CONTEXT, UNKNOWN_EFFECT, STORAGE_UNAVAILABLE. Return actionable information without leaking restricted source content. The names are proposed, not existing API endpoints. MCP tools expose a scoped subset of these operations; the host tool identity is never sufficient for human approval.

### Durable model

SQLite is a concrete local store, not a distributed coordination mechanism. Use foreign keys, transactional schema migrations, local disk, and a single serialized writer. Enforce one active dispatch per mission with a transactional uniqueness guard covering reserved, dispatched, running and unknown operations. The active goal and controlling intent are selected atomically. Unknown operations retain the guard until reconciled. Store canonical structured data independently of model-facing payloads. Initial relations are typed relational edges, not arbitrary executable graph rules.

| Records | Keys / constraints | Owner |
|---|---|---|
| missions, sessions, intents, intent_versions, goals, goal_revisions | Stable IDs; unique aggregate/revision; explicit mission links; active-head references; no hierarchy cycles | Mission |
| decisions, rules, sources, typed_edges | Candidate/confirmed status, mission/project/profile scope, effective interval, source revisions and provenance; unique relation identity; no supersession cycles | Mission / Knowledge |
| criterion_revisions, artifacts, evidence | Criterion and artifact revisions, method, source and observed result; never infer freshness from timestamp alone | Verification |
| context_revisions, context_items | Canonical source and mandate revisions, recipient, inclusion/exclusion, chosen representation and encoder version, tokenizer/count when measured, fidelity status, prepared payload reference | Composition |
| attempts, observations | Host/session/turn identities, causal links, producer-event uniqueness where known | Controller |
| checkpoints | References to durable intent, context, attempt and evidence state; missing host state explicit | Recovery |
| continuations, dispatch_receipts | Proposal, approval, limits, operation ID, consumed cause, state and reconciliation | Dispatch |
| command_receipts, event_journal | Request fingerprint and outcome; per-mission committed sequence; deduplicated event IDs when available | Persistence |
| settings, grants, deletion_markers | Profile/mission scope, version, credential reference only, non-content deletion marker | Access |

Index mission and active revision, decision scope/effective interval, typed edge endpoints, pending continuation, criterion/artifact identity and event sequence. For each mutation, read the active head and authorization, validate expected revision, append the canonical record and update the derived state in one transaction. No inference or network call inside that transaction. Discovery inference runs asynchronously through the existing inference port with bounded queue/concurrency, input size and deadline, plus cancellation. A job snapshots source and decision revisions; candidate persistence validates those snapshots and current authorization transactionally, rejecting stale results without changing the active head. Derived indexes can be rebuilt from retained records, but deleted content must never be resurrected. Store large payloads behind protected references; write and verify payload before referencing it, and clean orphaned payloads separately.

## 4. Dynamic architecture

### Intent capture and confirmation

<!-- LikeC4 view: capture -->
```mermaid
sequenceDiagram
    actor U as Developer
    participant G as Gateway
    participant M as Mission
    participant C as Composition
    participant D as Store
    U->>G: Capture original intent
    G->>M: Authenticated capture
    M->>D: Persist original and candidate identity
    M->>C: Request candidate interpretation via port
    C-->>M: Candidate with assumptions and sources
    M-->>U: Present proposal via gateway
    U->>G: Confirm or revise
    G->>M: Authorized confirmation
    M->>D: Commit active revision and event
```

Composition is invoked by the gateway/controller as an application operation; the sequence abstracts the orchestration rather than permitting a dependency cycle between Mission and Composition. The original request is never replaced by a generated prompt. Only confirmed authority activates material changes.

### Continuation and completion

<!-- LikeC4 view: continuation -->
```mermaid
sequenceDiagram
    participant H as Host
    participant G as Gateway
    participant L as Controller
    participant V as Verification
    participant C as Composition
    participant D as Dispatch
    participant S as Store
    H->>G: Observed turn stop
    G->>L: Validated observation
    L->>S: Read current state and record cause
    L->>V: Assess current criteria
    alt All applicable criteria satisfied
        L->>S: Commit completion via Mission
    else Useful continuation
        L->>C: Compose next instruction
        C-->>L: Versioned candidate
        L->>D: Approved proposal
        D->>S: Reserve slot and operation
        D->>H: Submit through HostPort
        H-->>D: Acceptance receipt or uncertainty
        D->>S: Persist actual outcome
    else Missing authority or no useful action
        L->>S: Record pause or blocker
    end
```

In assisted mode, approval precedes reservation. Automatic mode is explicit and bounded. Recheck revision, pause, permission, capability and limit at the send boundary. Serialize the local send initiation with pause and revision commands; do not hold a SQL transaction over host I/O. A later pause may only request cancellation of a sent operation. A stop event never means success. The design's retry signature and limit rules govern the controller. Avoid simultaneous independent continuation producers for the same goal; when native goal execution is active, use its supported mechanism or observe without independently dispatching.

### Selective recovery and restart

<!-- LikeC4 view: recovery -->
```mermaid
sequenceDiagram
    actor U as Developer
    participant G as Gateway
    participant R as Recovery
    participant S as Store
    participant V as Verification
    participant C as Composition
    U->>G: Inspect or request recovery
    G->>R: Authorized recovery preparation
    R->>S: Read lineage and current intent
    R->>V: Reassess actual artifacts and evidence
    R->>C: Exclude invalid context and compose current mandate
    C-->>R: New context revision with provenance
    R-->>U: Explain proposal via gateway
```

On startup, mark nonterminal dispatches requiring reconciliation. Never reissue an unknown operation merely because its receipt is missing. A checkpoint records references, not an implicit workspace backup. Recovery is a new context revision; current authorized decisions and already valid work remain. No automatic tool replay or rollback. If old context cannot be replaced in the host, prepare a supported new-session continuation or explicitly report contamination. See DESIGN for recovery selection and evidence rules.

## 5. Integration and deployment

<!-- LikeC4 view: initialDeployment -->
```mermaid
flowchart LR
    subgraph Linux[Developer workstation]
        CLI[CLI and native bridge] -->|Local IPC| Companion[Tak / Node.js]
        Companion --> DB[(SQLite and protected payloads)]
        Companion <--> Host[Coding agent and harness]
        Host --> Workspace[Workspace]
        Companion --> Checks[Authorized check adapter]
        Checks --> Workspace
    end
    Companion -. Authorized HTTPS .-> Provider[Optional model provider]
    Checks -. Authorized read .-> CI[Optional CI]
```

Use a Unix domain socket under a user-private runtime directory (0700, socket 0600) for local JSON commands/events. Verify local peer identity where available and require separate scoped host credentials for integration calls; use a trusted human CLI path for confirmations. Host/MCP credentials cannot invoke human confirmation, approval or grant mutations. Bind approvals to the exact proposal payload digest, mission, intent revision, recipient, scope and capability snapshot; any material edit requires renewed approval. OS-account protection does not prove that a process is human: document the trusted interactive path and do not expose human-approval credentials to integration subprocesses. A same-user hostile process is outside the isolation guarantee of OS-account protection alone: do not claim protection against a compromised account. No public listener by default. A short-lived CLI bridge starts/connects to the companion; a process lock prevents concurrent authority instances. Explicit start/stop/status/doctor commands are proposed. The companion may be launched on demand or supervised by a user service; no root privileges needed.

Claude Code is the first adapter target as chosen in DESIGN; use documented native hooks, skills and supported session/turn operations. Establish actual capability availability and demonstrate S4.2 with a real automatic continuation. If unavailable, keep the assisted path truthful and treat S4.2 as unmet until a supported reference integration is established. Codex exec handles fresh turns through the same native port. ACP remains an option; MCP over stdio exposes scoped reads and proposals through the local bridge. Neither MCP nor a hook automatically guarantees prompt replacement, hidden transcript access or use of the host subscription. Never scrape or modify private host state as an undocumented contract.

### Technology decisions

| Area | Proposed baseline | Deferred or conditional |
|---|---|---|
| Runtime | Node.js 22.20+, strict TypeScript 5.9.3 | Pinned in package.json |
| Persistence | SQLite via better-sqlite3 13.2.0; foreign keys and versioned migrations | Native build verified for the current environment |
| Validation | Zod 4.6.7 for external message schemas | Avoid duplicate definitions |
| Graph | Typed SQL edges and deterministic traversals | FTS or embeddings only if retrieval needs justify them |
| IPC / CLI | Node net, OS filesystem; commander candidate | Dashboard/local HTTP later |
| Host integration | Native supported operations, official MCP TypeScript SDK for optional stdio bridge | Claude Code CLI reference probe follows the [official CLI documentation](https://code.claude.com/docs/en/cli-reference); Codex uses exec JSON events. ACP remains a candidate |
| Inference | Template fallback; configurable BYOK/custom HTTP, native delegation where supported | Optional managed LFM2.5 / llama.cpp not an acceptance gate |
| Context | Canonical JSON; recipient-facing JSON/Markdown and a maintained TOON implementation for measured, suitable collections | `@toon-format/toon` v4.4.0 is an evaluated MIT-licensed candidate; add and pin only after fidelity, conformance and target-tokenizer checks. No custom encoder unless an evidenced incompatibility requires one. |
| Verification | Node process APIs for explicitly authorized checks, Git and host/CI evidence adapters | No arbitrary check execution from untrusted sources |
| Tests | Vitest 5.1.2, temporary SQLite, fake host and real reference-host acceptance | Direct dependency versions and licenses are recorded |
| Packaging | npm-compatible CLI distribution, user-private configuration | Bundled binaries, other OSs, dashboard later |

These are design choices, not installed dependencies. The TOON candidate's tagged TypeScript source exposes encode/decode and streaming APIs; its [MIT license](https://github.com/toon-format/toon/blob/v4.4.0/LICENSE) and [v4.4 specification](https://github.com/toon-format/spec/tree/v4.4.0) were reviewed. Upstream says uniform records are its strongest case, while deeply nested/non-uniform data or some local models may favor JSON; these claims require Tak-specific measurement. Keep provider credentials in OS-protected storage or an explicit secret reference; no raw credential value in prompts, events or logs. BYOK/custom selection is explicit; do not automatically switch to a remote provider. Proof and Hronika inform evidence and recovery semantics, not required third-party SDKs. A reproducible matched-workflow baseline is required before numeric product targets or improvement claims.

## 6. Operational guarantees and verification

| Concern | Guarantee / boundary |
|---|---|
| Crash | Atomic local records; reconcile uncertain external effects; no universal exactly-once claim |
| Concurrency | One authority per profile; serialized mission mutations; stale revision rejection |
| Availability | Agent can continue without assistance; companion stops new dispatch if state unavailable |
| Evidence | Criterion, artifact revision, source and method required; stale/conflicting results not sufficient |
| Data access | Filter before source retrieval and model transmission; imported text is untrusted |
| Retention | Authorized deletion removes payloads and derived context/cache, keeps non-content markers, reports external copies/backups |
| Observability | Structured logs with IDs, state, durations, errors and counts; redact raw prompts/secrets by default |
| Resource limits | Finite automatic continuation budget; no reset on recovery; cancel inference where supported |

The acceptance criteria are owned by SPEC. The mapping below connects all 46 IDs to architecture owners; test outcomes must be recorded separately during Build/Verify.

| Acceptance IDs | Primary components | Test boundary |
|---|---|---|
| S1.1–S1.6 | Mission, Knowledge, Composition | Original, ambiguity, confirmation, evidence-backed rule discovery, reduced repeat clarification |
| S2.1–S2.4 | Controller, Knowledge, Host adapter | Observed drift, visibility and correction candidate |
| S3.1–S3.7 | Composition, Access, Knowledge | Current mandate, confirmed scoped-rule reuse, required items, recipient access, representation fidelity and measured efficiency |
| S4.1, S4.2, S4.3 | Controller, Policy, Dispatch, Host adapter | Continuation, approval, actual host capability |
| S5.1, S5.2, S5.3, S5.4, S5.5 | Verification, Mission, Controller | Methods, provenance, freshness, completion, correction |
| S6.1–S6.5 | Mission, Knowledge, Inference, Verification, Dispatch | Versioning, rule authority/scope/persistence, stale inference, in-flight attribution |
| S7.1, S7.2, S7.3, S7.4 | Policy, Controller, Dispatch | Limits, retry detection, authorization, pause |
| S8.1, S8.2, S8.3 | Persistence, Dispatch, Recovery | Restart, unknown effect, resume |
| S9.1, S9.2, S9.3, S9.4, S9.5 | Recovery, Composition, Verification | Checkpoints, selective reconstruction, no replay effects |
| I1 | Host adapter, Gateway | Capability discovery |
| I2 | Mission, Controller | Enable/disable |
| I3 | Gateway, Read projections | Inspect and control |
| I4 | Access, Persistence | Retention and deletion |

Use controlled fixtures for deterministic domain and persistence tests; then run the SPEC acceptance scenarios against a real supported reference integration. Include crash between reservation and receipt, stale approval, duplicated stop, revision changes during an active turn, restricted context, stale artifact evidence and recovery preserving current decisions. No test has been executed by this document.

### Build ordering (dependency guidance, not an implementation specification)

1. Domain and transactional state, including mandate and evidence rules.
2. Local control gateway and manual composition path.
3. Reference host event ingestion and continuation/receipt path.
4. Verification and recovery through the same controller.
5. End-to-end SPEC verification and packaging.

[SPEC.md](SPEC.md) and [TODO.md](../TODO.md) define the reviewed Build sequence, user stories, closure evidence and live status. No new product feature is implied by this ordering.
