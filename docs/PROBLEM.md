# Tak · Product brief

Product direction · Task companion

**Your intent. Unbroken.**

Tak is a task companion for developers working with agents. It helps you see what you asked for, what changed, what still needs you and which results you can trust. It follows work across prompts, interruptions and handoffs. **No important request should silently disappear.** When observation fails, show the gap.

A developer asks for a fix and a compatibility check in one mission. The fix passes. A side question interrupts the check and the agent compacts its conversation. When work resumes, the engineer needs to know which result is proven and which goal is still open. The [mission and goal model](DESIGN.md#mission-progress) keeps that distinction across sessions.

The scarce resource is the engineer's attention. A side question during a long run should cost one question, not a reconstruction of the entire task. A developer returning tomorrow should be able to find the interrupted request, inspect the last trustworthy result and decide what to resume.



## Context

While work is running, the engineer needs a live view across connected sessions and a way to steer one without losing the others. Afterwards, the same view should explain how a prompt, correction or interruption related to the eventual result and suggest what to try next. A compacted agent can need a fresh instruction even when the human request has never changed.

An agent can execute a series of actions toward a goal, but the user still needs to communicate what matters, clarify decisions, monitor progress, correct misunderstandings, and decide whether the result is acceptable. Native goal and continuation mechanisms can reduce repeated prompting. They do not, by themselves, establish that the goal faithfully represents the user's intent or that the result satisfies it.

Tak starts with coding agents. Its proposed role is to augment human intent, maintain it across execution, adapt the context supplied to the agent, and use evidence to determine whether further work is needed. The prompt is an instruction derived from the current intent, not the unit of work that must persist.

Long-running work also needs a way to recover from invalid assumptions and unsuccessful attempts. A continuation can be technically possible while its inherited context is misleading. Useful progress should survive recovery without treating failed work as a valid basis for the next action.

**Product principle:** Preserve the intent. Sustain the progress. Recover from failure. Prove the outcome.

## Problems

| Problem | What we know and what remains uncertain |
|---|---|
| **An instruction may not express the full intent** (S1). A user knows the desired outcome but may omit constraints, relevant decisions, or acceptance conditions. | This is a motivating product observation. Whether augmentation reduces misunderstandings without adding incorrect assumptions is a hypothesis. |
| **Intent can drift during execution** (S2). An agent may take an action that is locally reasonable but conflicts with an earlier decision or the actual goal. | A long-running goal needs a stable reference against which observed actions can be assessed. The frequency of meaningful drift and the availability of observations vary by host. |
| **Context can lose relevance or continuity** (S3). Earlier decisions, current work, and remaining requirements may not be represented in the next instruction. | The earlier product brief cites reports of lost history and compaction state across environments. These support specific continuity failures, not a general estimate of intent loss. [Cross-device report](https://github.com/openai/codex/discussions/14067) · [Compaction report](https://github.com/openai/codex/issues/29302) |
| **Continuation can require repeated human intervention** (S4). The user may need to say what to do next even when the objective and constraints are already established. | The proposed benefit is to use existing goal mechanisms and observed progress to continue authorized work. The amount of avoidable intervention remains unmeasured. |
| **Reported completion is not verified completion** (S5). The agent may report success while a requirement remains unmet or untested. | Revision-specific checks and explicit verification procedures are existing mechanisms for establishing limited claims about results. [GitHub required checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) · [Proof](https://github.com/IfeOlulesi/proof#how-it-works). These mechanisms do not establish that every aspect of human intent is measurable. |
| **Intent changes can be confused with implementation adjustments** (S6). A correction may change the desired outcome, or merely change the way to reach it. | The system needs to distinguish authorized changes to the goal from adaptations within an existing goal. The usability of that distinction remains a product hypothesis. |
| **A continuation loop can stall or exceed its mandate** (S7). Repeating unsuccessful actions may consume resources, and a new action may require approval. | Continuation is useful only within authorized limits. The system must distinguish an actionable next step from a blocker, missing evidence, or a need for human judgment. |
| **An interruption leaves the next action uncertain** (S8). A user returning to an unfinished objective needs to know what remains and which observations can be trusted. | The earlier product brief identifies unknown operation outcomes as a recovery problem. The same concern applies here when continuing an intent: an unacknowledged action should not be assumed to have failed or succeeded. [Recovery example](https://github.com/omnigent-ai/omnigent/blob/5bd50aa443db4a759a13951d47474482868dae00/omnigent/session_recovery.py) |
| **Failed attempts can contaminate the context of subsequent work** (S9). An agent may carry invalidated assumptions, obsolete tool results, or unsuccessful strategies into a retry. Restarting from scratch may discard useful progress and require the user to reconstruct decisions. | Hronika illustrates an alternative: checkpointing agent interactions, rewinding context, and inspecting or replaying recorded steps. Its published descriptions support the existence of these mechanisms, not their effectiveness for our target users. [Hronika](https://www.hronika.io/) · [Independent description](https://launchdaily.info/products/hronika). Context recovery alone does not undo external actions or establish that the restored state is correct. |

The product hypothesis is that developers delegating multi-step goals can spend less time repeating instructions and checking progress if a layer maintains the intended outcome, prepares relevant context, supports bounded continuation and selective recovery, and connects acceptance conditions to evidence. The cited examples illustrate particular problems; they do not establish their prevalence or prove the proposed solution works.

## Target users

- Individual developers using coding agents for work that requires more than one interaction or execution attempt.
- Engineers and teams that need delegated work to respect project decisions, constraints, and acceptance conditions.
- Developers integrating agent-based workflows into existing engineering environments who want to retain control of goals, continuation, and verification.

The initial audience is the developer delegating a software engineering objective. General-purpose agent workflows are a possible later application, not an initial requirement.

## Current alternatives

| Approach | Existing value | Question for this product |
|---|---|---|
| Native agent goals and loops | Maintain execution toward a goal and support continuation where the host provides it. | Can intent augmentation, context adaptation, and evidence-based stopping improve the native experience without duplicating the loop? |
| Prompt and context engineering | Improve instructions and select relevant information. | Can the same intent remain useful as the work state changes? |
| Memory and project instructions | Preserve information or reusable guidance across interactions. | Can the product distinguish applicable decisions, current progress, and outdated context? |
| Harnesses and orchestration | Provide execution capabilities, lifecycle management, and workflow coordination. | Can the product use these capabilities without becoming another execution platform? |
| Verification and Proof | Define checks, collect evidence, and report results. | Can verification results drive the next authorized continuation and determine goal satisfaction? [Proof](https://github.com/IfeOlulesi/proof#how-it-works) |
| Agent state versioning and recovery | Checkpoints, context rewind, inspection, compaction and recorded replay can support recovery from unsuccessful steps. [Hronika](https://www.hronika.io/) · [Feature description](https://launchdaily.info/products/hronika) | Can the product use the current intent and verification evidence to choose a useful recovery point, preserve valid progress, and avoid repeating invalidated actions? |

These are categories of overlapping capabilities, not a claim that existing products lack them. Native capabilities should be reused when sufficient. An integration or contribution to an existing project may be preferable to implementing a separate mechanism. A standalone product is justified only if the combined experience provides meaningful benefit over existing workflows.

## Product opportunity

Work can begin in conversation. The developer can stay hands-on, delegate bounded work, or alternate between them within a mission. The same record supports immediate help, later inspection and learning from recurring corrections.

Prompt intelligence brings four capabilities together before, during and after a turn.

- **Intent intelligence:** clarify and augment the user's request while preserving its original meaning and authority.
- **Context intelligence:** supply relevant decisions, constraints, observations, and remaining work at the point of use; exclude invalidated assumptions from active context without erasing the authorized history.
- **Continuation intelligence:** determine whether to proceed, correct, recover, verify, pause, or ask for a decision; use native agent mechanisms where available.
- **Verification intelligence:** associate acceptance conditions with evidence, distinguish verified results from assertions, and use the verdict to guide continuation.

Recoverability is a cross-cutting product capability, not a fifth intelligence or a separate product. Three kinds of state matter: the current authorized intent, the context actually supplied to the agent, and the observed execution state (including artifacts and evidence). Recovering an earlier context must not silently revert a newer human decision, imply that external effects were undone, or make historical evidence current. The system should use verification results to distinguish useful progress from failed attempts and guide a safe continuation. Where recorded observations are available, users should be able to inspect the failed trajectory without automatically executing its actions again.

The intended experience is *express once, achieve with proof*. This is not a promise that every task succeeds or that no clarification is ever necessary. The user should not need to repeat information or authorize actions again when the required decision has already been made and remains applicable.

## Evaluation dimensions

Evaluate the whole Tak-assisted workflow against the native agent workflow across three complementary outcome dimensions:

- **Human interaction efficiency:** reduce avoidable repeated instructions, clarifications and steering while retaining required confirmations, approvals and user control.
- **Information efficiency and fidelity:** supply relevant, authorized and semantically faithful context with less unnecessary information. Token count is one measure, not a proxy for comprehension; include mandatory-content retention and measured latency.
- **Execution effectiveness:** improve verified task outcomes and useful progress while accounting for rework, elapsed time, retries and resource use. A faster or cheaper run that violates the mandate or produces an incorrect result is not an improvement.

The primary measure is active human attention per verified outcome at comparable scope and quality. Count time spent managing Tak itself. The [measurement design](DESIGN.md#attention-accounting) keeps failures and missing observations visible.

## Goals and non-goals

| Goals | Non-goals |
|---|---|
| Preserve the original request and a current, authorized interpretation of the intent. | Infer permission from a goal or silently change the goal to declare success. |
| Augment instructions with relevant context and explicit acceptance conditions. | Build a general-purpose prompt editor or require a separate chat interface. |
| Maintain alignment and support adaptive continuation within user-defined boundaries. | Replace the coding agent, harness, or general-purpose orchestrator. |
| Reuse existing agent goals, lifecycle events, and continuation mechanisms where supported. | Assume that every host exposes interception, observation, or automatic continuation. |
| Use evidence and verification results to establish satisfaction or uncertainty. | Treat model assertions as sufficient evidence or promise formal proof for every subjective requirement. |
| Preserve user control over changes, approvals, stopping, and resumption. | Run indefinitely, bypass permissions, or automatically expand the authorized scope. |
| Recover from failed attempts while retaining applicable decisions, valid progress, and traceable evidence. | Promise universal rollback of agent state, workspace changes, or external effects; replay side-effecting actions automatically. |

The baseline covers an authorized mission through verification and recovery. The companion extends continuity to conversations around that mission. Observing a fork does not imply the ability to create one, replay actions or restore a host. See [SPEC.md](SPEC.md) for acceptance and [TODO.md](../TODO.md) for delivery status.

## Success criteria

| Outcome | Measure |
|---|---|
| Understand and preserve intent (S1, S2, S6) | Count missing or incorrectly added requirements, constraint violations, avoidable clarifications, and unauthorized changes to the goal. Compare the final outcome with the user's confirmed intent. |
| Maintain context and recover progress (S3, S8) | Time to the first useful action after context loss or interruption; number of applicable decisions omitted, stale facts reused, and uncertain actions repeated without checking. |
| Reduce avoidable intervention (S4, S7) | Count manual reminders and continuation requests, total human effort, elapsed time, and resource use. Distinguish avoidable relaunches from legitimate approvals and changed requirements. |
| Establish verified completion (S5) | Check whether each applicable criterion has current, relevant evidence; count false completion declarations and unjustified acceptance of stale or missing evidence. |
| Keep continuation bounded (S4, S7) | Check whether the system stops or pauses at configured limits, permission boundaries, unresolved blockers, and conditions requiring human judgment. |
| Recover selectively after failure (S9) | Count invalidated assumptions reused, valid completed work unnecessarily repeated, applicable decisions lost, and external actions repeated without reconciliation. Measure recovery time and compare the resulting evidence with the current intent and artifact revision. |
| Human interaction efficiency | Count avoidable repetitions, clarification requests and manual steering separately from necessary decisions and approvals; measure human turns and effort. |
| Information efficiency and fidelity | Compare actual target-tokenizer input, context-preparation latency and relevant-content coverage across supported representations. Verify that obligations, exceptions and provenance survive; include Tak's inference tokens and latency. |
| Execution effectiveness | Compare current, verified criterion outcomes, false completion claims, rework, retries, elapsed time and total resource use. Include incomplete and abandoned tasks. |

Compare the same representative tasks with the native agent workflow and with the layer enabled, using the same host and model versions, goals, permissions, acceptance conditions, checks and resource budgets. Alternate run order where practical to reduce learning effects. Record user interactions, actual token counts from the target tokenizer, latency, verified outcomes, rework and Tak's own inference costs. Do not treat upstream format benchmarks or an IPC microbenchmark as this product baseline. Record incomplete and abandoned tasks as well as successes. Reduced interaction or token count is not an improvement if correctness, information fidelity, user control or total resource efficiency deteriorates. Establish and report the baseline before assigning numerical product targets or claiming improvement.
