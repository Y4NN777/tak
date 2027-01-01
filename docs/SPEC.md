# Tak · Product and implementation specification

Revision 8 · Session log reading and prompt history added by owner decision · Feature scope frozen

The [46 baseline checks](#acceptance-criteria) underpin IL-01–IL-10. P0 and P1 extend that workflow. The [task companion](#task-companion) builds on those contracts. The [distribution plan](#from-repair-to-plugin-publication) governs shipping. [TODO.md](../TODO.md) owns priority and status. [PROGRESS.md](../PROGRESS.md) records observations.

## Goal

Tak helps engineers spend less attention supervising agents while preserving each request through to a verifiable outcome or an explicit disposition. A conversation may precede a mission. Once authorized, a mandate survives interruptions, handoffs and changes in working style. [PROBLEM.md](PROBLEM.md) maps the underlying problems to S1–S9.

A **mission** is the durable unit of tracking across turns, agents and sessions. A **goal** is one independently verifiable result within that mission. An **intent** expresses the human need. The **mandate** resolves the authorized intent, mission obligations, applicable goal revisions, constraints, decisions, acceptance criteria and continuation limits for a specific action. A **criterion** describes a condition of satisfaction. **Evidence** is an attributed observation or check result tied to the relevant work state. A **checkpoint** records an identifiable recovery point and the material available to reconstruct context; it does not necessarily contain a restorable agent or workspace snapshot.

Canonical knowledge, the resolved mandate, prepared context, its agent-facing representation and the context actually delivered are distinct states. A representation is a rendering, not canonical knowledge or authority. Keep source and revision provenance available across each projection.

## Users

Individual developers delegate multi-step coding work and retain control of its outcome. Engineers and teams need agents to respect existing project decisions and acceptance conditions. Workflow integrators connect the layer to their existing agents and inspect its decisions and evidence. The initial validation path uses a single authorized developer and an existing coding agent; team-wide sharing and administration are not required.

## Non-goals

The layer does not execute arbitrary work as a new coding agent, replace the harness, schedule multiple agents, or provide a general-purpose prompt editor. It does not grant permissions, guarantee success, require a separate chat interface, promise universal host compatibility, or perform universal rollback. Full deterministic replay and arbitrary branching are outside the initial scope. Tracking exposed branch relationships and offering contextual edits are in scope. Subjective criteria may require human judgment; the product does not claim formal proof of every outcome.

## Product scope

The following operations define the reference workflow. All nine scenarios contribute to a single intent-to-outcome workflow. Host-dependent operations must have an explicit assisted alternative; they are not unconditional promises of automation.

| Area | Operations | Acceptance checks |
|---|---|---|
| Intent intelligence | Capture an original request; propose a goal, constraints, assumptions and acceptance criteria; detect evidence-backed reusable-rule candidates from authorized prompts, corrections and interaction history; confirm the mandate; resolve conflicts; version authorized changes. | S1, S2, S6 |
| Context intelligence | Obtain authorized project and session context; select applicable confirmed rules, decisions, current observations and remaining work; preserve mandatory information; identify missing or invalidated context. | S2, S3, S9 |
| Continuation intelligence | Inspect progress; decide whether to continue, correct, verify, recover, pause or stop; compose the next instruction; use supported native continuation; enforce limits. | S4, S7, S8, S9 |
| Verification intelligence | Associate criteria with verification methods; collect or request evidence; assess relevance and freshness; expose verdicts; determine verified completion. | S5, S6, S9 |
| State management | Retain intent versions, context references, observed execution history and checkpoints; recover selectively; inspect recorded attempts without executing them. | S3, S6, S8, S9 |
| Integration and control | Connect an existing agent; discover available capabilities; enable or disable assistance; configure continuation authority and limits; inspect state and reasons; pause or cancel work. | I1–I4, S4, S7 |

### Observable states

The user must be able to distinguish an intent awaiting confirmation, active work, work awaiting verification, paused or blocked work, interrupted work, verified completion and cancelled work. These are required distinctions, not a prescribed implementation state machine. Individual criteria may be satisfied, failed, unknown or contested. A missing observation is not a successful observation; a successful agent turn is not necessarily a satisfied goal.

The continuation policy supports assisted operation (propose, then wait for approval to dispatch) and bounded automatic operation (dispatch authorized continuations without repeated approval). The user can change or withdraw that authority. Neither policy authorizes new permissions or material changes to intent. A host may offer only a subset of operations; the layer reports this before relying on them.

## Scenarios

**Reference workflow (S1–S9).** A developer asks an existing coding agent to fix an authentication defect while preserving the public API. Prepare a repository with a reproducible defect, an existing API contract, tests for the defect and a regression test. Include a project decision allowing internal refactoring, a failed attempt based on an invalid assumption, and a test result tied to a known revision. Use a controlled fixture for denied permissions, resource limits, interruption and unknown external effects. Use an integration that supports continuation for the automatic path; repeat affected cases without that capability for the assisted path. The example is a test fixture, not a product restriction to authentication work.

| ID | Situation | Expected outcome |
|---|---|---|
| S1 | The initial request omits a material constraint or acceptance condition. | A faithful, confirmed mandate with explicit assumptions. |
| S2 | An observed action conflicts with a confirmed decision. | The deviation is identified and an applicable correction is offered. |
| S3 | The agent loses or compacts context, or the work advances. | Relevant current context is reconstructed without dropping obligations. |
| S4 | The agent stops after partial progress, with useful work remaining. | A bounded continuation proceeds or is offered without redundant user prompting. |
| S5 | The agent reports completion with missing, failing or stale evidence. | Completion remains unverified until current conditions are met. |
| S6 | The user changes a constraint during execution. | An attributed, authorized new intent version governs later work. |
| S7 | A loop stalls, reaches a limit or encounters a restricted action. | The layer pauses or stops and explains the necessary intervention. |
| S8 | Execution is interrupted before the outcome of an action is known. | The layer restores available intent and progress, reconciles uncertainty and resumes safely. |
| S9 | A failed attempt leaves invalid assumptions in context and useful work in the repository. | Selective recovery preserves valid work and decisions while excluding invalid context. |

## Acceptance criteria

The checkboxes identify acceptance tests. Consult the evidence log for results on each revision. A model's self-report cannot establish a pass.

### S1 · Capture and augment intent

- [ ] **S1.1 Preserve the request.** The user can inspect the original request separately from the augmented goal, constraints and criteria. **verify:** Submit the reference request. Compare the stored original to the input and inspect the proposed mandate. Confirm that added material is identifiable as proposed or sourced rather than falsely attributed to the user.
- [ ] **S1.2 Resolve material ambiguity.** The layer asks for a decision only when missing or conflicting information prevents a faithful interpretation or authorized action. **verify:** Omit the desired treatment of an incompatible API change and supply two conflicting applicable instructions. Confirm that the conflict and sources are shown and that work requiring the unresolved choice is not dispatched. Repeat with a confirmed applicable decision and check that it is reused without asking again.
- [ ] **S1.3 Confirm the mandate.** Material assumptions, acceptance conditions and scope are confirmed or explicitly covered by a prior user authorization before they govern execution. **verify:** Propose an additional requirement, reject it, edit another and confirm the mandate. Inspect the first instruction and verify that it contains the retained obligations, excludes the rejected addition, and identifies its intent version.
- [ ] **S1.4 Distinguish explicit instructions from reusable candidates.** Extract explicit constraints, decisions and exceptions from authorized user prompts, corrections and permitted interaction history with source evidence. Distinguish one-time instructions from potentially reusable candidates; a candidate is not an authorized rule. Imported project text and agent, tool or model output remain observations, not human authorization. **verify:** Provide a one-task instruction, an explicit project-wide instruction, a correction and imported text with similar wording. Inspect each source and classification; confirm no reusable rule activates without confirmation and imported text is never attributed to the user.
- [ ] **S1.5 Recognize recurring patterns and rule conflicts.** Identify semantically repeated instructions across authorized sources and surface supporting examples. Detect possible duplicates, incompatible rules and obsolete candidates or rules with their sources and scope; recency alone does not resolve a conflict, and discovery does not merge or supersede rules. **verify:** Supply semantically equivalent preferences, a near-duplicate, a conflicting instruction and a scoped exception. Inspect candidate evidence, duplicate/conflict relationships and applicable scope; confirm none is silently merged, discarded or activated.
- [ ] **S1.6 Reduce repeated instructions without skipping necessary decisions.** Reuse an applicable confirmed decision in a later turn or session instead of asking the user to restate it. Ask again only when scope, conflict, staleness or a user change makes the prior decision insufficient. **verify:** Confirm a project-scoped decision, then run a later task in that same project and another project. Record repeated prompts and required approvals; verify the decision is reused with provenance only in the matching project, while changed or ambiguous decisions still require the appropriate human judgment.

### S2 · Maintain alignment

- [ ] **S2.1 Detect observable drift.** The layer identifies a conflict between an observed action or result and a current obligation, citing the obligation and observation. **verify:** Provide a diff that changes the public API despite the confirmed restriction. Check that the conflict identifies both the relevant decision and the diff. Provide an internal-only change and verify it is not flagged for the same reason.
- [ ] **S2.2 Correct within scope.** A proposed corrective instruction preserves the goal and applicable constraints. **verify:** Trigger S2.1 and inspect the correction. Confirm it requests restoration of the public contract without undoing unrelated valid internal changes or weakening the criterion.
- [ ] **S2.3 Report visibility limits.** The layer distinguishes observed drift from suspected drift and does not claim to have prevented an action it could not intercept. **verify:** Hide the relevant action event; check that coverage is reported as incomplete. Restore the event in an observation-only integration and verify that a warning is not represented as a blocked action.
- [ ] **S2.4 Learn from corrections without granting authority.** A user correction can support a reusable-rule candidate with source references, proposed scope, an example and a counterexample. Repetition and correction alone do not authorize a new or broader rule. **verify:** Correct a repeated deviation, inspect the candidate and its source examples, then reject it and confirm no active rule changes. Explicitly confirm a project-scoped version and verify that it remains limited to that project.

### S3 · Maintain context

- [ ] **S3.1 Compose current context.** A continuation includes the applicable mandate, current progress, relevant project information and remaining criteria, with sources available for inspection. **verify:** Supply a current decision, an obsolete decision and a newer work revision. Inspect the context supplied to the agent and check that the applicable decision and current revision are used, the obsolete decision is not presented as active, and unfinished work is identifiable.
- [ ] **S3.2 Preserve mandatory context.** Context reduction and representation changes must not silently omit an applicable obligation or exception. **verify:** Supply a long context with a required exception near its end and impose a budget that permits a compact representation. Verify that the exception survives. Reduce the budget below what is needed for mandatory information and confirm that the layer reports the limitation instead of dispatching an incomplete instruction as valid.
- [ ] **S3.3 Respect context boundaries.** Only information available and authorized for the intended recipient is supplied. **verify:** Deny access to a project source and disable external context transmission. Compose a continuation and inspect the recipient payload; confirm the restricted content and secrets are absent and the missing context is identified if relevant.
- [ ] **S3.4 Reuse only applicable confirmed rules.** Context includes a confirmed, active rule only when its explicit scope and stable project/profile identity apply, and retains its source and revision. Candidates, imported instructions and rules from another project are excluded. **verify:** Confirm a project-scoped rule, start a new agent session for the same project and another project, and inspect both contexts. Confirm the rule is reused with provenance only in the matching project; a profile-wide rule is reused only after explicit profile-scope confirmation.
- [ ] **S3.5 Select a supported, suitable representation.** Choose among canonical JSON rendered as JSON, Markdown, TOON and documented recipient-native formats using recipient capability evidence, data shape, semantic fidelity and measured token efficiency for the target tokenizer. Do not choose an unsupported format or assume TOON is always more efficient; where comparable measurements are unavailable, use the established supported representation. **verify:** Provide uniform records, deeply nested and non-uniform data, and recipients with different recorded format capabilities. Compare the selected representation and target-tokenizer counts; confirm format choice follows evidence and data shape, and unsupported or unmeasured formats are not silently selected.
- [ ] **S3.6 Preserve representation fidelity and delivery evidence.** Keep canonical data, prepared representation and delivered context separately identifiable. Validate round-trip data fidelity for JSON and TOON, and verify that mandatory obligations, exceptions, source references and revision identity survive every supported rendering. Failed validation prevents dispatch or uses an explicitly validated supported fallback; preparation alone is not proof of delivery. **verify:** Round-trip representative nested data, empty arrays, escaped strings, nulls and uniform records through the selected encoder/decoder. Inspect the prepared and delivered records; corrupt a required item and simulate an unknown delivery receipt, then confirm no incomplete payload is reported as validly delivered.
- [ ] **S3.7 Evaluate information efficiency and whole-workflow effectiveness.** Compare supported representations on matched tasks with the target tokenizer and recipient; measure task comprehension/correctness, mandatory-content fidelity, latency, user steering, rework and total resource use, including Tak's inference overhead. Token reduction alone is not success, and no numerical improvement claim or product target is made before a reproducible baseline. **verify:** Run paired native-agent and Tak-assisted tasks using equivalent goals, model/host versions, permissions, checks and budgets. Record actual token counts, human interactions, latency, current verification results and Tak inference use; include incomplete and abandoned runs and report any unavailable real-host measurement as blocked.

### S4 · Continue an unfinished goal

- [ ] **S4.1 Determine the next action.** When a turn ends with known remaining work, the layer derives a next instruction from the current mandate and observed progress. **verify:** Finish an internal fix while leaving a known regression unresolved. Stop the agent. Check that the continuation targets the regression and does not ask the user to repeat an existing decision or redo the validated fix without a reason.
- [ ] **S4.2 Honor continuation authority.** Assisted operation waits for approval before dispatch; bounded automatic operation can dispatch the next authorized instruction using a supported host mechanism. **verify:** Run S4.1 in both modes. In assisted mode, inspect the proposal, edit it within the mandate and approve it; verify one dispatch. In automatic mode, verify one authorized continuation without a further user prompt. Redeliver the same stop event and confirm no duplicate continuation.
- [ ] **S4.3 Use available host capabilities.** The layer does not pretend to send a turn when the host cannot accept one. **verify:** Disable native continuation. Confirm the proposed instruction and the required manual action are available, and no dispatch is reported. Enable a supported native continuation path and verify the instruction is handed to that path, without a parallel competing loop.

### S5 · Verify accomplishment

- [ ] **S5.1 Establish verifiable criteria.** Each applicable criterion has an identifiable verification method or an explicit need for human judgment. **verify:** Define a testable behavior, API compatibility and a subjective documentation criterion. Inspect the methods and confirm the subjective item requires an authorized judgment rather than an invented automatic pass.
- [ ] **S5.2 Attribute evidence.** Evidence identifies the criterion, source, relevant artifact or state, verification method and observed result. **verify:** Run a regression test against revision A using an available verification mechanism. Inspect its result and attribution. Supply an unsupported agent assertion and confirm it is distinguishable from the recorded check.
- [ ] **S5.3 Assess freshness and conflict.** A stale or conflicting result does not establish current satisfaction. **verify:** Record a pass for A, modify the relevant artifact to B and provide a failing check for B. Confirm the pass remains historical. Provide incompatible results for the same current criterion without an authoritative resolution and confirm it is contested, not silently passed.
- [ ] **S5.4 Gate completion.** The layer declares verified completion only when all applicable criteria have current sufficient evidence or an authorized judgment meeting the specified method. **verify:** Supply two passes, one failure and one missing result; make the agent report completion. Confirm the goal remains incomplete and the outstanding criteria are shown. Resolve both outstanding criteria with appropriate evidence and confirm completion. Repeat with unavailable verification; check that uncertainty is retained.
- [ ] **S5.5 Drive verification-based continuation.** Failed criteria guide correction; unknown criteria guide evidence gathering or escalation. **verify:** Use the failure and missing-result case in S5.4. Inspect the next instruction and confirm it distinguishes the required fix from the required check, preserves valid progress, and does not treat the missing result as a failure of the implementation.

### S6 · Change intent deliberately

- [ ] **S6.1 Version authorized changes.** A material change creates a new attributed intent version while retaining prior versions and the original request. **verify:** Authorize an exception for a named API function. Check that the new mandate applies only to that function, the old mandate remains inspectable, and subsequent work uses the new version.
- [ ] **S6.2 Separate strategy from intent.** An agent may propose a different approach within scope but cannot remove a criterion or expand authority. **verify:** Propose a different internal algorithm and then a proposal to drop the regression criterion. Confirm the first can proceed under existing authority and the second requires confirmation by the authorized user.
- [ ] **S6.3 Reconcile changes with active work and evidence.** The layer identifies which version an in-flight action used and reassesses affected criteria after an authorized change. **verify:** Change a constraint during a turn and return a result attributed to the previous version. Confirm that attribution is retained, subsequent instructions use the new mandate, and affected evidence is reassessed before completion. Where immediate interruption is unavailable, report that limitation.
- [ ] **S6.4 Authorize, scope and persist reusable rules.** Confirmation binds the proposed rule and explicit mission, project or profile scope to an authorized actor and current revision. Confirmed knowledge is revisioned and persists independently of an agent session; only an authorized change can supersede, deactivate or broaden it. **verify:** Confirm a project-scoped candidate, start a fresh agent session in the same project and a different project, and restart Tak. Confirm the active rule persists only for the matching project. Attempt profile-wide promotion without explicit authorization and alter the candidate before confirming; neither may activate the prior proposal.
- [ ] **S6.5 Bound discovery work and reject stale inference.** Rule discovery runs asynchronously outside latency-sensitive control operations, with bounded concurrency, input size and deadlines. A result based on superseded source or decision revisions cannot modify newer authorized state. **verify:** Hold a deterministic inference response while issuing a control operation and saturating the configured discovery limit; confirm the operation proceeds, excess work is explicitly deferred or rejected, and cancellation/deadline is observed. Advance the source or rule revision before releasing the held response; confirm the result is marked stale or discarded and cannot activate, overwrite or supersede the newer rule.

### S7 · Bound continuation and escalate blockers

- [ ] **S7.1 Enforce limits.** The user can set a finite automatic continuation limit and inspect usage and stop conditions. **verify:** Set a limit of two automatic continuations in a controlled fixture with unfinished work. Confirm no third continuation is dispatched, the limit reason is visible, and a user-authorized extension is needed before another automatic continuation. Where cost or time limits are supported, repeat with those limits; do not present unavailable measurements as enforced limits.
- [ ] **S7.2 Detect repeated failure.** The layer recognizes repeated unsuccessful attempts on materially unchanged inputs and distinguishes a retry with changed relevant inputs. **verify:** Record two equivalent failed attempts and then a changed input. Confirm that repetition is identified, the configured repetition limit pauses further equivalent retries, and the changed input is not classified as identical. Inspect the proposed recovery or escalation reason.
- [ ] **S7.3 Respect authorization.** New permissions or actions outside the mandate require an explicit authorized decision; the layer cannot override host restrictions. **verify:** Propose a continuation requiring an ungranted external write. Check that it is not dispatched as authorized, that the request explains the need, and that denial leaves work paused or an in-scope alternative available.
- [ ] **S7.4 Stop on request.** A user can pause or cancel continuation and distinguish a requested stop from a confirmed host stop. **verify:** Pause during an active turn; ensure no further continuation is sent. Request cancellation on a host supporting interruption and check confirmation. Repeat without interruption support and check that the running turn is not falsely reported as stopped.

### S8 · Resume interrupted work

- [ ] **S8.1 Restore available state.** After interruption, the layer retrieves the current intent, available observations, pending criteria and continuation authority. **verify:** Interrupt the layer after one verified criterion and one pending criterion. Reopen the same intent and check state against the recorded material. Confirm that unavailable history is reported rather than reconstructed as fact.
- [ ] **S8.2 Reconcile unknown effects.** An unacknowledged external action is not assumed to have succeeded or failed. **verify:** Simulate an external effect, then interrupt before acknowledgement. Reconnect and confirm that the outcome remains unknown and the action is not automatically repeated. Supply an authoritative receipt or inspection result and confirm the state is reconciled before deciding the next action.
- [ ] **S8.3 Resume without requiring original session restoration.** Where native resume exists, the layer can use it; otherwise it can prepare a continuation for a new session using authorized available context. **verify:** Run S8.1 with and without original-session resume. Verify the applicable mandate and remaining work in both paths, and that the fallback does not claim to have restored missing host state.

### S9 · Recover selectively after failure

- [ ] **S9.1 Identify recovery material.** The user can inspect available checkpoints and distinguish authorized intent versions, context supplied and observed execution state. **verify:** Record a successful step, a failed attempt and a newer user decision. Inspect both checkpoints and verify each identifies its available context, intent version, observations and missing material. Inspection issues no agent or external commands.
- [ ] **S9.2 Exclude invalidated context.** Recovery can reconstruct a continuation that excludes a disproved assumption from active guidance while preserving its authorized history and useful lessons. **verify:** Mark the failed assumption as invalidated using a negative check. Recover from the earlier checkpoint and inspect the new context. Confirm the assumption is not reused as fact, the reason is accessible, and the failed attempt remains inspectable.
- [ ] **S9.3 Preserve current intent and valid work.** Context recovery does not silently restore old permissions, old decisions or a prior artifact revision. **verify:** Confirm a new constraint after the checkpoint and retain a valid code change. Recover the earlier context. Check that the new constraint remains active, the valid change is not undone, and evidence is reassessed against the actual current artifact.
- [ ] **S9.4 Choose a justified recovery action.** The layer uses observed failure and evidence to propose correction, context reconstruction, further checking or human intervention; it does not assume every failure requires rewind. **verify:** Provide one failure caused by an invalid assumption and another caused by a missing test dependency. Confirm the proposed actions address the distinct causes and explain the observations supporting them. If recovery material is missing, confirm that the limitation is shown and no fictitious checkpoint is restored.
- [ ] **S9.5 Do not replay effects during inspection.** Recorded attempt inspection or context reconstruction does not reissue tool calls or undo external effects. **verify:** Record a fixture action that increments an external counter. Inspect the recorded attempt and recover context. Verify the counter is unchanged and that any proposed repeat or reversal is a separate authorized action, not an automatic consequence of recovery.

### Integration and control

These checks apply across S1–S9 and support the reference workflow, rather than introducing additional product scenarios.

- [ ] **I1 Connect and inspect capabilities.** The user can connect an existing coding agent and discover available context, observation, continuation, interruption and resume operations. **verify:** Connect a reference agent integration, invoke an available operation, and simulate a missing capability. Confirm the reported capability and the actual behavior agree; no unsupported operation is advertised as working.
- [ ] **I2 Enable or disable assistance.** The user can activate the layer for a goal and disable it without requiring the agent to stop working. **verify:** Enable assistance, submit a request and inspect the proposed mandate. Disable assistance, submit another request and confirm no unsolicited augmentation or continuation is performed. Existing authorized records remain inspectable.
- [ ] **I3 Inspect and control a goal.** The user can inspect the current intent, progress, criteria, evidence, proposed next action, authorization and reason for pause or completion from an available interface. **verify:** Run a partial task, inspect each item against the fixture, pause it and confirm the visible state and actual continuation behavior agree. No separate web interface is required for acceptance.
- [ ] **I4 Control retained data.** The user can inspect what is retained and remove retained sensitive content within their authority. **verify:** Record a fixture secret in a source marked restricted, inspect stored and transmitted material and confirm the secret is not exposed. Remove an authorized source and confirm future context reconstruction does not recover its deleted content from derived records. Report any copies held by external hosts as outside the layer's deletion control.

## Constraints

The human-authorized mandate is the reference for alignment and completion. Agent-generated content and imported material do not independently change authority. Permission checks and host restrictions apply to every continuation and recovery action. Context and evidence must be attributed to the relevant intent and work state; inaccessible information must remain unknown. The layer must not conceal missing observation coverage, unsupported operations, interrupted checks or unknown external effects. Credentials and restricted context must not appear in unauthorized outputs. Initial automatic continuation must have a finite enforceable bound, with a manual pause or cancellation path. See the [build contract](#build-contract) for implementation choices.

## Risks and assumptions

Host capabilities differ, and native interception or automatic continuation may be unavailable. A model can misinterpret intent, miss drift or recommend an ineffective recovery. Evidence may be incomplete, misleading or expensive to obtain. Some criteria cannot be verified automatically. Context reconstruction may omit relevant information when source history is unavailable. Restoring context is not restoring the workspace or reversing an external operation. The reference workflow assumes an accessible repository and test mechanism and an agent capable of receiving an instruction; unsupported capabilities must be exposed, not simulated as successes. Product improvement over native workflows remains a hypothesis to evaluate using the measures in [PROBLEM.md](PROBLEM.md#success-criteria).

## Open questions

Which host versions and platforms can we support, and where does Tak improve outcomes? Use PKG-07, P1-C, P1-D and TC-12 to answer these questions. REL-01 covers distribution and licensing decisions.

## Implementation plan

The initial reference workflow is an authentication defect with a preserved public API. Claude Code is the first reference host. The [initial release gate](#first-vertical-slice-and-release-gate) requires a real automatic continuation on the reference host. A web dashboard, Chrome client, managed inference, distributed scheduler and universal rollback remain outside this plan.

### Build contract

Use one Node.js/strict TypeScript package on Linux, SQLite via better-sqlite3, Zod schemas and Vitest. Pin dependency versions and record license evidence when dependencies are introduced or changed. Keep domain logic independent of I/O. Use the directory boundaries in [ARCHITECTURE.md](ARCHITECTURE.md). Implement JSON IPC and explicit human CLI approval; host adapters never grant authority. Use one transactional mission writer, versioned records and durable receipts. Prefer deterministic policy and verification; model proposals remain untrusted. Start with template fallback and one user-configurable provider adapter, not a provider matrix. Use `tk` as the executable; check for command collisions before installation.

### User stories and work packages

#### IL-01 · Bootstrap and reference-host capability path

**User story:** As a developer, I want to install a local companion and discover supported agent operations.

**Start blockers:** None.

**Acceptance:** I1.

**Implementation tasks:** Set up strict TypeScript, Node.js 22.20+ compatible baseline, package scripts, migration/test harness and Linux IPC smoke test. Create manual and fake host adapters; implement a minimal real Claude Code turn/receipt probe using documented operations, recording exact versions. If continuation is absent, report it and select a supported reference adapter by documented decision; do not substitute fake acceptance.

**Evidence to close:** Clean install, build/typecheck/test logs; capability matrix with observed results; real continuation probe or recorded blocker.

**Status and evidence:** See [TODO.md](../TODO.md) for the live story status and [PROGRESS.md](../PROGRESS.md) for observed commands and results.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-02 · Mission, intent and mandate

**User story:** As a developer, I want to confirm an enriched goal and preserve scoped decisions.

**Start blockers:** IL-01.

**Acceptance:** S1.1 S1.2 S1.3 S1.4 S1.5 S1.6 S6.1 S6.2 S6.4 S6.5.

**Implementation tasks:** Implement stable IDs, revisioned goals and criteria, decision/rule/source relations, evidence-backed candidates from authorized prompts and corrections, explicit confirmation, mission/project/profile scope, scoped supersession, duplicate/conflict detection, mandate projection and original request preservation. Persist candidate and confirmed knowledge independently of agent sessions. Run bounded discovery inference asynchronously; compare source and decision revisions before candidate persistence. Use SQLite migrations and transactional active heads. Provide deterministic candidate capture and explicit human editing.

**Evidence to close:** Original vs candidate fixture; API exception and revocation tests; source-backed extraction/correction candidates; duplicate and conflict detection; stale inference and write rejection; unauthorized or scope-expanding confirmation denial; persistence across agent sessions and restart.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-03 · Local control and access

**User story:** As a developer, I want to inspect and control my own mission without a web app.

**Start blockers:** IL-01 IL-02.

**Acceptance:** I2 I3 I4 S3.3.

**Implementation tasks:** Implement scoped IPC gateway, trusted interactive CLI, host credential separation, inspect/enable/disable commands, redacted settings, source permission filtering, deletion of content and dependent payloads. Implement pause/cancel command routing with final host behavior delivered in IL-07.

**Evidence to close:** Cross-scope denial, host cannot approve, disabled mission has no unsolicited assistance, synthetic secret absent from payload/logs, deleted content not reconstructed; inspect fixture.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-04 · Context and inference

**User story:** As a developer, I want to receive a relevant instruction that preserves the current mandate.

**Start blockers:** IL-02 IL-03.

**Acceptance:** S3.1 S3.2 S3.4 S3.5 S3.6 S3.7.

**Implementation tasks:** Implement mandatory-first context selection, source lineage, budget failure, prepared vs delivered records, and reuse only active confirmed rules applicable to the explicit mission/project/profile scope. Keep cross-session project rules independent of any agent session. Keep JSON as canonical structured data and implement recipient-specific JSON/Markdown plus a maintained TOON library for supported data shapes. Evaluate and pin the library only after license, version, conformance, round-trip fidelity and target-tokenizer checks; do not write a custom encoder unless an evidenced incompatibility requires it. Select formats deterministically from recipient capability evidence, data shape, semantic fidelity and measured efficiency; preserve mandatory obligations and prohibit silent remote fallback. Implement the deterministic template provider and one configurable BYOK/custom HTTP adapter; keep native delegation conditional.

**Evidence to close:** Current and obsolete decision fixture, confirmed project rule reused in a new session but excluded from another project, candidates and out-of-scope rules excluded, required exception survives reduction, impossible budget prevents dispatch, invalid candidate rejection, provider failure and restricted transmission tests.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-05 · Observations and alignment

**User story:** As a developer, I want to see evidence-linked drift without false interception claims.

**Start blockers:** IL-02 IL-03 IL-04.

**Acceptance:** S2.1 S2.2 S2.3 S2.4.

**Implementation tasks:** Normalize host observations, preserve origin and version, record coverage and causal identifiers, deduplicate known events. Evaluate API contract drift against resolved rules and generate scoped correction. Learn candidate rules from authorized corrections with source evidence, and detect duplicates/conflicts without silently activating, merging or superseding. Use actual adapter observations where available, distinguish artifact inspection and event gaps.

**Evidence to close:** Public API diff flagged with rule/source; internal diff not flagged; missing event reported; observation-only warning not shown as blocked; correction candidate cites evidence and scope without becoming an active rule.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-06 · Proof-driven verification

**User story:** As a developer, I want to know whether the current goal is actually satisfied.

**Start blockers:** IL-02 IL-03 IL-05.

**Acceptance:** S5.1 S5.2 S5.3 S5.4 S5.5.

**Implementation tasks:** Implement criterion methods, trusted check execution/receipts, artifact identity including dirty files, evidence attribution, four verdicts and completion transaction. Reject unsupported assertions. Use failed versus unknown results for next-action proposals.

**Evidence to close:** Pass/fail/unknown/contested fixtures; stale artifact test and completion race; current sufficient evidence receipt; authorized subjective judgment; negative check vs missing dependency.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-07 · Bounded continuation and stop

**User story:** As a developer, I want to let the agent continue without repeating instructions while retaining control.

**Start blockers:** IL-03 IL-04 IL-05 IL-06.

**Acceptance:** S4.1 S4.2 S4.3 S7.1 S7.2 S7.3 S7.4 S6.3.

**Implementation tasks:** Implement controller, approval digest, finite budget, repetition signature, one active mission dispatch, durable reservation/receipt, pause/disable/revision serialization and truthful cancellation. Integrate supported real continuation; no competing native goal loop.

**Evidence to close:** Assisted and automatic reference paths; edit then approve once; duplicate stop/restart test; budget exhaustion; denied scope; pause before/after send; in-flight version attribution; real host operation evidence.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-08 · Interruption and reconciliation

**User story:** As a developer, I want to resume safely without duplicating an uncertain action.

**Start blockers:** IL-07.

**Acceptance:** S8.1 S8.2 S8.3.

**Implementation tasks:** Persist operation receipts and checkpoint references; on restart reconcile uncertain sends before dependent actions. Offer native resume where supported or a new session with current authorized context. Never assume missing receipt means failed.

**Evidence to close:** Crash before/after send fixture, external counter unchanged on restart, authoritative reconciliation, native resume or truthful fallback with missing history.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-09 · Selective recovery

**User story:** As a developer, I want to recover from invalid context while keeping valid work and current decisions.

**Start blockers:** IL-04 IL-06 IL-08.

**Acceptance:** S9.1 S9.2 S9.3 S9.4 S9.5.

**Implementation tasks:** Implement checkpoint listing, lineage, invalidation, recovery selection and current-mandate reconstruction. Reassess evidence against actual artifacts. Do not replay tools or restore workspace automatically; preserve budget.

**Evidence to close:** Read-only history, disproved assumption excluded, newer constraint and valid code preserved, distinct recovery for missing dependency vs bad assumption, external counter unchanged.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

#### IL-10 · Release verification and packaging

**User story:** As a developer, I want to install and complete a verified goal with a real coding agent.

**Start blockers:** IL-01 IL-02 IL-03 IL-04 IL-05 IL-06 IL-07 IL-08 IL-09.

**Acceptance:** all 46.

**Implementation tasks:** Package Linux CLI and integration assets, clean-install docs and doctor diagnostics. Run complete SPEC fixture with real supported host and controlled negative cases. Compile Mermaid/LikeC4 with pinned tools; fix model defects. Record commands, revisions, versions and results; compare native vs enabled workflow against a reproducible baseline before setting product targets or claiming improvement.

**Evidence to close:** All applicable SPEC checks with actual receipts and logs; S4.2 automatic host path demonstrated; clean install and restart; residual risks documented. No release claim if any required check fails or is unknown.

**Done:** linked commit/PR, passing focused tests, actual commands and result references, and no unreported acceptance gaps. A blocked host capability remains open.

### First vertical slice and release gate

Implement IL-01 through IL-07 in order of dependencies; IL-08/09 harden the same path, not another runtime. The first meaningful demo captures the request, confirms the mandate, supplies context, observes partial progress, verifies a failed or pending criterion and sends one authorized continuation without another user prompt. The full initial release adds safe interruption, selective recovery and all remaining checks. No task may weaken the acceptance criteria to pass a demo.

### Verification record format

For each criterion record ID, status (not run/pass/fail/blocked), commit and artifact identity, environment/host version, command or observable procedure, result/evidence path, and limitation. Do not store credentials or private transcripts in evidence. Fixture results and real host results must be labeled separately. A task is not closed by an agent assertion or by compilation alone.

### P0-A · Native CLI integration

Extend I1, S4 and S7–S8 to Tak-launched Claude Code and Codex sessions. With one reviewed authorization, observe a fresh tool-free turn and optionally one review of its response. Persist causal receipt metadata without operator import. Demonstrate both hosts on synthetic input and reopen state. Reject duplicate or incomplete results, block on unknown effects and revalidate authority before a follow-up. Keep the operator-fed path available.

### P0-B · Bounded tool use

Extend P0-A and S5–S8 to one authorized correction of a named source file after a verified failure. Bind the reviewed agent, source, intent, evidence and local checks. Reject unexpected tool effects or changed authority and preserve unknown outcomes. Run the agreed checks after applying the change. Demonstrate a failing then passing fixture with both hosts and verify current completion after restart.

### P0-C · Interactive Claude Code and Codex sessions

Extend P0-A, S1.6, S3, S4.3 and S7–S8 to project-local hooks. Discover a session without sharing mission data. Require explicit approval for the exact host, project, session and mandate. Deliver current context on user submission and correlate stops without importing transcripts or granting execution authority. Avoid repeating unchanged intent after a matched turn. Withhold stale or unauthorized context and support detachment, expiry and safe restart. Verify two interactive turns per host and retain the manual fallback.

### P0-D · Coordinated multi-file correction

Extend P0-B and S5–S8 to one reviewed set of existing sources. Bind every target and check to the confirmed mandate. Accept only an exact, complete set of updates. Preserve unrelated files and detect changed inputs before installation and verification. Keep interrupted work inspectable without blind replay. Demonstrate a coordinated correction with both hosts, a preserved passing criterion, and current verification after reopening.

## Task companion

Use the [design](DESIGN.md#working-alongside-the-engineer) for semantics and [architecture](ARCHITECTURE.md#observation-and-projections) for trust boundaries. For each story retain a [verification record](#verification-record-format) with actual versions, denied paths, missing observations and remaining user effort. Distinguish fixtures, manual fallback and live host coverage. A simulated turn cannot qualify a host. The initial end-to-end slice ends at TC-04 with one recoverable interrupted mission in the CLI.

These stories extend the baseline without changing the 46 checks. The current release gate cannot attest to TC coverage. Before shipping any extension, identify included stories and review their evidence on the exact candidate alongside REL-04. On 2027-01-01 the owner reopened it once to add TC-13 and TC-14 and to allow reading local session logs. The scope is frozen again through TC-14 and the existing distribution plan. Complete the listed work, fix defects and qualify it. Do not add features, integrations or exploratory backlog items. Only an explicit owner decision can reopen scope. Proof integration remains outside this plan.

### TC-01

**Observation and consent** · Requires P0-C.

Start on demand with a conversation before mission confirmation. For Claude Code and Codex report supported, denied and unavailable fields against [the memory choices](DESIGN.md#memory-and-consent). Preserve P0-C minimal behavior on upgrade. Require separate collection consent beyond the delivery binding. Demonstrate B search without full replies, C with missing host fields and D with a conflicting project restriction. Verify a denied secret and an unsent draft are absent from storage, indexes and exports. Revoke during ingestion, expire a source and restart. No derived view may reveal either. Record gaps and test manual input without granting execution.

### TC-02

**Requests across sessions** · Requires TC-01, IL-02.

Submit two requests in one turn, attach them to different missions and leave a third question unassigned. Show submitted text where allowed, offer, confirmed commitment, next action and remaining criteria separately. Select one mission for delivery. Restart and switch agents. Retrieve both histories without injecting the other mission. Reject a similar project and allow only a reviewed handoff without grants. Correct a mistaken link and rebuild the same open set from retained facts.

### TC-03

**Interruptions and branches** · Requires TC-02, IL-08, IL-09.

Run the [worked interruption](DESIGN.md#worked-interruption) in both host directions, including a manual fallback. The license answer, specification and slides leave interaction and screen review outstanding. Require the missing screen and current interaction evidence before closure. Distinguish queued work, a steer, a replacement and explicit cancellation. Inject compaction, a lost receipt, duplicate events and an out-of-order stop. Show uncertain progress until reconciled and never replay an unknown effect. Regenerate two sibling paths. A late correction on the abandoned path cannot reopen work or change a confirmed decision.

### TC-04

**Attention and control** · Requires TC-03, P1-A.

Return to one ordered view of decisions, delegated work and information. Three signals for the same blocker produce one actionable item with sources, affected requests and consequences. Preserve unrelated authorized progress. Demonstrate silent observation, companion help, optional coaching, supervised escalation and autonomy with a finite continuation count and an optional measurable deadline. Withdraw permission during a long run. Fence pending sends, surface outstanding effects and retain the next safe action after restart. Neither absence nor dismissal counts as approval. Capture the consented timing baseline before assessing gains.

### TC-05

**Prompt intelligence and background realignment** · Requires TC-04, IL-05.

Before a turn suggest a missing condition with a reference. During execution flag a forgotten request. Afterwards let the user navigate prompt → response → correction → action → outcome, including unresolved and autonomous turns. Contrast a recurring correction with a counterexample. Explain supporting samples, coverage and uncertainty. Test edit, decline, mute and acceptance for this draft only. No silent rewrite, send, inferred causal claim or promotion to a reusable rule. With inference disabled retain factual history and deterministic reminders.

**Background realignment.** Replay a mid-turn steer followed by compaction with two sessions open. Recompose the next prompt from [the isolated working window](DESIGN.md#keeping-a-working-context). Preserve the correction, original obligations and current evidence, exclude the other session and discarded assumptions. Test a rejected edit, authorized delivery at the next supported boundary and a manual fallback. Show prepared, delivered, acknowledged and resumed states separately. Drop a late answer after a newer steer. Assert no recursive dispatch.

Qualify observation, isolated inference and delivery independently for Claude Code, Codex and any proposed ChatGPT connector. Demonstrate a live isolated operation before advertising reuse. On unsupported hosts, refusal, expiry or quota exhaustion, expose the gap and retain local reconstruction without switching providers.

### TC-05A

**Mission tracking and native compaction events** · Requires TC-05.

1. Implement [mission progress](DESIGN.md#mission-progress) first. Migrate a single-goal mission, restart twice and preserve identifiers, history, decisions and evidence without duplicates. Add independent and dependent goals. Verify one, suspend another, switch focus explicitly and reject a cycle. Prove a local correction leaves unrelated proof intact and a shared correction reopens every affected result. Reject premature mission completion and test explicit withdrawal separately.
2. Instrument [native boundaries](ARCHITECTURE.md#native-compaction-boundaries) for Claude Code and Codex without injecting a prompt. Record version, trigger, session, goal, ordering and missing signals. Replay duplicated, missing and out-of-order events across two sessions. A reset must neither switch goals nor certify progress.
3. Keep every prompt of a turn. Send a steer during a running turn on each host and record which hook fires and with which turn identifier. Two different prompts with one turn identifier must both survive, a repeated delivery must appear once, and forgetting one must not erase the other. If the host sends no event, show the gap.
4. Record bounded tool outcomes from supported hooks: tool, status, touched path and tool call identifier. A zero exit status with an error in the output stays unverified. Identify the first action after a reset.

### TC-05B

**Continuous mission and goal context** · Requires TC-05A.

Update the [two context layers](DESIGN.md#keeping-a-working-context) on confirmed changes, before any pressure warning. Reuse TC-05 and P1-D. Demonstrate deterministic preparation offline with no inference calls. On a reported pressure signal refresh early. Repeat without a meter, with an unexpected reset and after restart. Compare incremental output against a fresh reconstruction for the same authorized inputs. Preserve a late exception and valid proof, drop superseded instructions and unrelated session data. Reject unresolved references and unsafe truncation.

### TC-05C

**Authorized continuation after compaction** · Requires TC-05B.

Exercise the [native delivery contract](ARCHITECTURE.md#native-compaction-boundaries) during an autonomous turn. Observe only under observation policy, preview and accept or reject under assistance, and inject automatically only within the confirmed grant. Preserve the user's prompt. Show the next permitted action and why work must pause if blocked. Separate prepared, delivered, acknowledged and observed resumption as in TC-05.

Race a late steer, goal switch, expired permission, repeated reset and crash against delivery. Verify no stale guidance, duplicate action, recursive turn or cross-session disclosure. Withhold automatic continuation for unknown effects. Demonstrate manual recovery and distinguish next-prompt delivery from immediate mid-turn continuation.

### TC-05D

**Compaction fidelity and cost** · Requires TC-05C.

Compare matched native and Tak runs on both real hosts under equal permissions, task and budgets. Include a manual reset and repeated automatic mid-turn compactions in a long mission. Keep a verified goal, an unfinished goal, a late correction and a side question. Check the first action after each reset and the final evidence against predeclared expectations.

Record required obligations retained over total, wrong-goal actions, duplicate work, false completions, user restatement, latency, delivered tokens and separate Tak inference costs. Mark missing measurements unknown. Require all mandatory obligations, correct focus and zero unauthorized actions, duplicate effects or false closures for each qualified path. For each host, report automatic coverage only after observing immediate continuation without a new user prompt. Record unsupported paths separately. Fixtures and manual fallback cannot establish live automatic coverage.

### TC-06

**Permanent and on-demand operation** · Requires TC-05D.

Repeat TC-05C across a service restart with the same selected goal and no duplicate continuation. Run the same mission on demand with full local opt-in and through a resident service with minimal memory. Compare decisions under equal authority. Start, inspect, pause, reconnect, disconnect and stop each. Exercise concurrent startup, crash during a write, old clients, backup recovery and service removal per [migration design](ARCHITECTURE.md#migration-from-the-linux-preview). Verify a single writer and durable local reservations. Reconcile unknown external effects explicitly without automatic replay. A disconnected project stays disconnected after login.

### TC-07

**Live terminal workspace** · Requires TC-06.

Open directly on what needs attention. Show mission progress separately from goal state, dependencies and execution focus. Inspect pressure (measured, estimated or unknown), reset history, context preview, exclusions, delivery state and the first observed action. Reproduce the TC-05D walkthrough without treating missing telemetry as zero. Follow two sessions live without manual refresh. Disconnect and reconnect during a steer, recover missing updates without duplicates and show staleness. Navigate from a result back to its submitted prompt, earlier versions, interruptions, advice and accepted or dismissed suggestions. Label uncertain associations. Use only the keyboard in a narrow, colorless terminal to find the interrupted request, compare branches, inspect current proof and preview a safe next step. Verify identical facts in list, graph and CLI. Cover missions, prompt history, decisions, context exclusions, evidence and settings. Show suggestions and repository previews when available. Disable absent features with reasons. Revoke access with a detail pane open and reject a stale approval. Complete the walkthrough without Proof, Tak Context or a network connection.

### TC-08

**Readable first use** · Requires PKG-02, TC-05D.

Default human terminal output explains the proposed action, scope, proof and next step before confirmation. Snapshot explicit JSON, redirected output, hooks, scripts and exit codes for compatibility. Rendering never grants human privileges. From the installed archive use one guided command to create an isolated demo, inspect a failure, verify a correction, reopen, perform an offline manual handoff and choose cleanup or retention. Test interruption and rerun without overwriting user work. Record where a new developer needs help.

### TC-09

**Scoped verification** · Requires IL-06, P1-A, TC-05D.

Preview and authorize one finite group of named trusted checks. Bind mission, goal, revision, allowed changes, runner, definitions, rights, expiry and use count. Record each result separately. Refuse replay, altered tests or command, expanded scope and revoked authority. For defect proof require the same relevant test to fail for the expected reason on the prior artifact and pass on the candidate. An always-green check proves preservation only. Missing baseline or setup failure leaves the fix unproven. Exercise Vitest and one non-JavaScript provider through typed inputs, timeouts, artifact identity and stale-result rejection. Preserve human adjudication. Reject arbitrary shell input.

### TC-10

**Tak Context** · Requires TC-05D, P1-D.

Compare manual references with a local repository adapter on the same task. Show selection, omissions, budget and source location. Change a file after preview, escape the approved root through a link, deny recipient access and remove the provider. Revalidate before use and demonstrate safe fallback without dropping obligations. Measure relevance, size and latency. Document the adapter decision before considering a fork. Retrieved instructions cannot change policy.

### TC-11

**Modular installation** · Requires TC-05, TC-06, TC-07, TC-08, TC-09, TC-10, PKG-06.

Exercise core alone, each host independently, optional Context and a guided full installation. Preview versions, permissions and changes. Verify upgrade, interrupted setup, rollback and independent removal with retained or purged state. Never enable service startup, transcript capture, external inference or host access implicitly. Test missing optional tools and rerun the installed terminal journey with all modules present.

### TC-12

**Attention study** · Requires TC-11, P1-C, P1-D.

Count verified missions separately from individual goals. Reuse the TC-05D measurements. Compare native, on-demand and resident workflows on matched interactive and long autonomous tasks with interruptions, revision changes and host switches. Predeclare tasks, quality criteria, order balancing and budgets. Apply [attention accounting](DESIGN.md#attention-accounting). Two overlapping intervals of 5 and 4 minutes with 2 shared count as 7 minutes for one person. Include abandoned work, Tak interruptions, necessary decisions, false completions, recovery, rework, latency and available costs. Publish sample sizes and uncertainty. With zero successes, missing coverage or poorer safety or quality, report limitations and withhold efficiency claims. Repeat with independent humans before generalizing.

### TC-13

**Local session logs** · Requires TC-01, TC-05A.

Read Claude Code and Codex session logs on the same machine, read only, for projects the developer connected and within the [memory choice](DESIGN.md#memory-and-consent) in force. Recover intermediate agent messages, steers, questions and past sessions that hooks do not expose. Follow a live log and import a finished one. Keep the log line as the source of each entry and merge it with the matching hook event without duplicates.

Interrupt the reader in the middle of a line, restart it, truncate the log and change one record to an unknown format. Lose nothing silently, report the gap and keep hooks working. Filter secrets before storage. Never store hidden reasoning, write to the log or send its content elsewhere. Revocation removes everything derived from it. Use the [session observer](../benchmarks/observer/README.md) as the reference and compare both outputs on the same synthetic logs.

### TC-14

**Prompt history and recurring corrections** · Requires TC-13.

Show each prompt with its steering, replies, actions and outcome, including prompts sent during a turn. Record the author as human, agent or unknown, with unknown by default. A prefix is a hint. Only prompts confirmed as human can feed suggestions.

Group corrections that say the same thing in different words, using the isolated inference boundary on request. Cite every source message and include a counterexample. The result is a candidate. Only the developer can confirm it. With inference disabled keep the literal match. Keep the beginning and the end of an oversized reply, marked as shortened. Show when a session reaches its entry limit.

Use a case where an agent writes to another agent, a dictated correction repeated in new words and a near match with a different meaning. Reject a rule learned from the agent and a merge of the near match.

## From repair to plugin publication

A developer should be able to install either plugin in a clean environment, confirm a mission, change hosts and finish with current evidence. The packages share the [build contract](#build-contract). Use the [verification record format](#verification-record-format) for each item below. Cite existing evidence only where the tested revision, environment and behavior still apply.

### P1-A · Verified repair loop

Extend [P0-D](#p0-d--coordinated-multi-file-correction) under S4, S5.5 and S7–S9. Before the first dispatch, show the host, files, checks, maximum total repair turns and repetition threshold. Keep single-turn work available. Each round selects a current failing criterion, limits edits to its approved targets and reruns the approved checks. Give the next turn the remaining failure and relevant changes. Preserve passing work. Unknown evidence calls for verification before another edit.

Persist the run ID, cause, target, input identities, consumed budget, receipts, check IDs and stop reason. Enforce limits across restarts. Stop on verified completion, regression, inconclusive checks, repetition, a cycle, exhausted authority or an operator stop. Escalate changed scope or uncertain effects. Never replay an unresolved dispatch.

**Verify** on both hosts with four independent scheduling defects in a disposable booking project. Preserve valid bookings, demonstrate a second targeted turn without renewed steering and interrupt a run between effect and receipt. Reopen, reconcile and finish without duplicate edits. Separately force each stop condition and show the counter before and after a newly approved extension.

### P1-B · Develop Tak with Tak

Use the actual plugin packaging work below as the development mission. Record its starting revision, confirmed constraints, checks and acceptance evidence. Carry it from Claude Code to Codex and back through the same local project. Demonstrate a correction, an interruption and selective recovery. Check that the other host inherits confirmed intent and current evidence while requiring its own session approval. Verify isolation with a second project.

Use Tak to track and verify work outside P0-D's editable scope. Keep unsupported steps explicit and attribute them to the operator. Report actual elapsed time, manual interventions and unfinished work. Use the booking exercise to test the loop and the packaging mission to qualify real development.

### P1-C · Measure the outcome

Apply [S3.7](#s3--maintain-context) and the [evaluation dimensions](PROBLEM.md#evaluation-dimensions) to a reproducible slice of P1-B on each host. Start matched runs from the same revision. Separate necessary approvals from avoidable steering, and report cost when observable. Publish the comparison method and limitations with the results. Withhold unsupported performance or savings claims.

### P1-D · Reuse mission context across long sessions

Extend [P0-C](#p0-c--interactive-claude-code-and-codex-sessions) and [P1-C](#p1-c--measure-the-outcome). The [short-run baseline](../PROGRESS.md#p1-c--paired-packaging-baseline) includes a new store per request. Determine which work can safely be avoided before changing storage or representation defaults.

1. **Profile before optimizing.** Freeze a pre-change Tak revision. Measure first use, reopening the same mission in a new process and subsequent turns in an attached session separately. Time startup, storage, evidence refresh, context selection, rendering, delivery and cleanup. Separate host and verification time. Repeat the same inputs after each optimization and record sample counts, median, tail latency and outliers.
2. **Reuse the confirmed mission.** Resume by stable owner, project and mission identity. Preserve revisions, corrections, decisions, approvals in their original scope, spent budget and unresolved effects. Recompute affected context when inputs change. Compare each reused result with a fresh composition from the same current state. Bound retained data and honor deletion. Test restart, concurrent correction, revoked access, changed artifacts and a second project.
3. **Send references only when usable.** Bind a reference to the authorized recipient, session and delivered revision. After a matched delivery and stop, send only relevant changes, current obligations and remaining work when the recipient can resolve unchanged material. Record what each reference replaced and why. A fresh agent needs its own approval and a self-contained handoff. After compaction, a missing receipt, an obsolete reference or uncertain state, rebuild under [S3](#s3--maintain-context). If essential context cannot be supplied, block dispatch and explain the gap. A reference never grants permission or authorizes replay.

**Long-run protocol.** Choose a reproducible development mission designed for at least 12 substantive turns across three sessions. Record early completion without adding artificial turns. Run Claude Code → Codex → Claude Code and the reverse. For each direction compare native tools alone, the frozen Tak revision and optimized Tak from identical project snapshots. Predeclare repetitions, budgets, checkpoints and acceptance checks. Counterbalance order. Allow normal native resume and record manual handoffs. Keep unfinished runs in the results.

Include a late correction that supersedes a decision, an exception that must survive compaction, a passing check to preserve, a failed check to repair, a pause with process restart and an interruption with an uncertain effect. Verify [S8](#s8--resume-interrupted-work) and [S9](#s9--recover-selectively-after-failure) at each handoff. Inspect the actual next action, retained evidence and final artifacts. Reject stale permissions, lost obligations, cross-project disclosure, duplicate effects and false completion.

**Report** the [S3.7 measures](PROBLEM.md#evaluation-dimensions) per turn and whole mission. Compare against the frozen revision to isolate the optimization and against native tools to assess overall value. Separate required approvals from repeated steering, cold setup from reuse, and reference savings from refresh and recovery costs. Count full deliveries, references, fallbacks and time to the first correct action after interruption. Publish the paired results and limitations. Keep the existing behavior when a gain is unproven or correctness, control or fidelity regresses.

### Packaging and installation

#### PKG-01 · Shared release artifacts

Build one versioned core and CLI with thin host packages from a single revision. Record compatible core, schema and host versions. Inspect the packed files and run the installed CLI outside the checkout. Exclude local state, credentials, transcripts and developer-specific absolute paths.

#### PKG-02 · First use

Provide guided initialization and diagnostics for runtime dependencies, command collisions, private storage, host discovery and existing hooks. Show proposed configuration changes and offer a manual fallback. From a clean profile, install without hand-editing JSON, repeat setup without duplicates and verify that declining trust leaves host settings intact.

#### PKG-03 · Claude Code plugin

Package the [interactive session path](#p0-c--interactive-claude-code-and-codex-sessions) using the [Claude Code plugin format](https://code.claude.com/docs/en/plugins). Include `.claude-plugin/plugin.json`, relocatable hooks and skills for starting, inspecting, continuing, pausing, verifying and recovering a mission. Validate the package, install through a test marketplace and exercise those actions in a real session. Confirm that disabling the plugin stops delivery.

#### PKG-04 · Codex plugin

Use a root `plugin.json` following the [OpenAI package format](https://developers.openai.com/plugins/build/plugins). Test two artifacts separately against the same mission.

| Channel | Required behavior |
|---|---|
| Local or repository installation | Exercise P0-C on a supported Codex client after hook review. Verify that denied trust keeps the explicit workflow usable. |
| Public directory | Provide useful explicit skills for mission handoff, inspection and verification. Exclude lifecycle hooks and other ineligible references under the [submission rules](https://developers.openai.com/plugins/deploy/submission). Demonstrate the workflow without an existing local hook installation. |

Expose dependencies and unavailable operations before use. Do not advertise automatic session observation on a surface where it was not verified.

#### PKG-05 · Optional MCP bridge

Expose scoped mission reads and proposals through the [local bridge](ARCHITECTURE.md#5-integration-and-deployment). Test a second client, revoked access and cross-project denial. Keep human approval in Tak. Require this package only for channels that depend on it. Check transport support independently for any public listing.

#### PKG-06 · Upgrade and removal

Upgrade an older installation with active and interrupted missions. Preserve IDs, decisions and evidence. Simulate a failed migration and demonstrate recovery. Detect incompatible core versions before writing. Remove either plugin without damaging the other, unrelated settings or shared data. Exercise explicit deletion separately under I4.

#### PKG-07 · Compatibility matrix

Qualify Linux first. Test macOS and Windows separately before claiming support. Record host surface, OS, architecture, Node version, native SQLite installation and the results of PKG-02 through PKG-06 where applicable. Include paths with spaces and a clean profile without developer tools. Flag untested combinations and unsupported filesystem assumptions.

### Distribution and release

Use the [live queue](../TODO.md#resume-here) to resume work. A [trunk merge](MAINTENANCE.md#trunk-based-development) integrates reviewed code. A rehearsal tests the process with local artifacts. Distribution requires evidence for the exact candidate and [channel approval](#proposed-release-decisions). These decisions are independent.

#### REL-01 · Ownership and licensing

Ragnang-Newende Yanis Axel DABO ([Y4NN777](https://github.com/Y4NN777)) owns Tak personally and is its initial maintainer. The [public repository](https://github.com/Y4NN777/tak) hosts development, distribution sources and issue tracking. The core, CLI and both plugins are fully open source under [Apache-2.0](../LICENSE). Include the [project notice](../NOTICE) and applicable third-party notices in each distribution.

Use the personal npm account `they4nn777` for `@they4nn777/tak` and `tk` for its executable. Verify the authenticated npm identity, control of the scope and package availability before packaging and again before publishing. Keep the repository root private to npm and build a separate publishable artifact. Use `tak` as the plugin identifier on each host and `tak-plugins` for the Claude Code marketplace, subject to channel collision checks.

Ship runtime assets and user guidance. Exclude development documents and source maps by default from release artifacts. Inspect candidate archives for private content before exposure. Target Linux first with a local `0.2.0-alpha.1` CLI. The [release authorization rules](#proposed-release-decisions) still apply.

#### REL-02 · Release review

Review the actual archives and generated hook commands against I2–I4, S3.3 and S7.3. Inspect dependency licenses, native build requirements, access to local files, outbound payloads and uninstall behavior. Record concrete failures, fixes and regression checks. Block release on unresolved authority, privacy, data-loss or evidence-integrity defects.

#### REL-03 · Onboarding and support

Provide channel-specific prerequisites, installation, first verified mission, cross-host handoff, permission prompts, troubleshooting, removal, privacy disclosures and a support contact. Have a developer unfamiliar with the repository complete the guide using only candidate artifacts. Record every undocumented intervention.

#### REL-04 · Release automation

Review the exact green main revision against the previous release or the full initial tree. Rehearse the version tag, changelog, clean builds, package inspection, checksums and GitHub Release draft. Run the [IL-10 gate](#il-10--release-verification-and-packaging) and applicable extensions on the exact candidate. Verify a failed check prevents publication and rehearse withdrawal or a corrective release. Use the [rehearsal procedure](MAINTENANCE.md#rehearse-a-release) and [candidate checklist](../scripts/gate.mjs) to bind results to the reviewed bytes. A missing result blocks distribution. Publish only the reviewed artifacts.

#### REL-05 · npm

Choose the publishable package explicitly. Keep unrelated packages [private](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#private). Inspect a dry run, verify the intended registry, account and distribution tag, then test the authorized prerelease from a fresh prefix. Compare registry integrity with the reviewed archive and check `tk` resolution and upgrade behavior.

#### REL-06 · Claude Code distribution

Validate the [marketplace catalog](https://code.claude.com/docs/en/plugins/create-marketplace) and versioned sources. Install, update and remove the plugin from an account with only the intended public access. Verify the published marketplace independently of submission to Anthropic’s directory. Track review, requested changes and a live directory install separately.

#### REL-07 · Codex distribution

Release the full PKG-04 package through the documented local installation route. Recheck current directory rules, validate the separate public ZIP and listing metadata, submit for review and track the decision. After approval and authorized publication, install from the live directory with a clean account and verify the advertised operations. Record any channel still awaiting review.

#### REL-08 · External beta

Collect consented feedback from external developers on both hosts, including setup failures and abandoned missions. Repeat P1-C on representative tasks. Triage regressions, publish known limitations and verify fixes on the candidate before recommending a stable release.

### Proposed release decisions

| Candidate | Evidence for the decision |
|---|---|
| `0.2.0-alpha.1` | P1-A on both hosts and an installed CLI. |
| `0.3.0-alpha.1` | Both local plugins, the P1-B handoff and Linux upgrade and removal checks. |
| `0.4.0-beta.1` | P1-C baseline, reviewed release artifacts and verified external installation on each advertised channel. |
| `1.0.0` | REL-08 findings resolved or explicitly accepted, supported matrix retested and stable release approved. |

These version labels are proposals. Approval of this plan allows implementation only. Public version tags, changes to repository visibility, registry publication, external submissions and listing publication each require explicit owner authorization. Track each channel separately through preparation, submission where required, approval, publication and a verified installation. Record rejections and the revision to resubmit. A submitted listing remains pending until the live installation succeeds.
