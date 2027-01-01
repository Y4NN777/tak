import { Control } from "./control.js";
import { compose } from "./context.js";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { Mission } from "../domain/intent.js";
import { usage, type Attempt, type Grant } from "../domain/turn.js";
import type { TurnHost, TurnResult } from "../ports/turn.js";
import type { Knowledge } from "./knowledge.js";
import type { Observations } from "./observations.js";
import { digest } from "./missions.js";
import { propose } from "./continuation.js";

type Proposal = ReturnType<typeof propose>;
type Review = { plan: Proposal; recipient: string; approval: string };
type Approve = (action: string, review: Review) => Promise<void>;

export class Controller {
  constructor(private k: Knowledge, private log: Observations, private host: TurnHost) {}

  history(id: string) { return this.k.missions.read(id).attempts ?? []; }

  async restart(id: string, preference: string) {
    if (preference !== "native" && preference !== "new") throw Error("INVALID_INPUT");
    this.k.missions.read(id);
    const available = preference === "native" && await this.host.refresh();
    return this.k.missions.store.snapshot(() => {
      const status = new Control(this.k).status(id);
      const observations = this.log.list(id);
      const attempts = this.history(id);
      const ready = status.state === "active" && status.next !== null && status.next !== "reconcile";
      const candidate = this.k.missions.read(id).sessions?.at(-1);
      const session = ready && available && z.uuid().safeParse(candidate).success ? candidate : null;
      const material = ready ? compose(this.k, id) : null;
      return { status, observations, attempts, session,
        mode: !ready ? "blocked" : session ? "native-option" : "new-session",
        historyRestored: false, missing: ["host-history", ...(material?.missing ?? [])],
        context: material?.context ?? null, dispatched: false };
    });
  }

  async reconcile(id: string, input: unknown, approve: (action: string, details: unknown) => Promise<void>) {
    const proof = z.strictObject({
      operation: z.uuid(), session: z.string().min(1).max(4096),
      outcome: z.enum(["finished", "failed", "cancelled"]),
      reference: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/),
    }).parse(input);
    const scope = this.k.missions.scope;
    const inspect = (m: Mission) => {
      const attempt = m.attempts?.find(a => a.operation === proof.operation);
      if (!attempt || attempt.session !== proof.session) throw Error("INSPECTION_MISMATCH");
      if (attempt.status !== "unknown") throw Error("ALREADY_RESOLVED");
      return { id, head: m.head, scope, attempt, proof, revokeAutomatic: true };
    };
    const review = inspect(this.k.missions.read(id));
    const expected = digest(review);
    await approve("reconcile", review);
    this.write(id, proof.operation, m => {
      const current = inspect(m);
      if (digest(current) !== expected) throw Error("STALE_APPROVAL");
      current.attempt.status = proof.outcome;
      current.attempt.ended = new Date().toISOString();
      current.attempt.inspection = { actor: scope.owner, reference: proof.reference };
      delete m.grant;
      m.head++;
    });
    return proof;
  }

  private write(id: string, operation: string, change: (m: Mission) => void) {
    const service = this.k.missions;
    service.store.write(service.scope, randomUUID(), ["turn", id, operation], () => {
      const m = service.read(id);
      change(m);
      service.store.save(service.scope, id, m);
      return { id, head: m.head };
    });
  }

  private async awaitReceipt(id: string, operation: string, result: Promise<TurnResult>, abort: AbortController, expires?:number) {
    const poll = this.host.interruptible ? setInterval(() => {
      try {
        if (this.history(id).find(a => a.operation === operation)?.stopRequested) abort.abort();
      } catch { abort.abort(); }
    }, 50) : undefined;
    let timer: NodeJS.Timeout | undefined;
    try {
      const deadline = new Promise<TurnResult>(resolve => {
        timer = setTimeout(() => {
          abort.abort();
          resolve({ status: "unknown" });
        }, Math.max(0,Math.min(95_000,(expires??Infinity)-Date.now())));
      });
      return await Promise.race([result, deadline]);
    } catch { return { status: "unknown" } as const; }
    finally { clearInterval(poll); clearTimeout(timer); }
  }

  private review(plan: Proposal, recipient: string): Review {
    return { plan, recipient, approval: digest([this.k.missions.scope, plan, recipient]) };
  }

  private guard(m: Mission, cause: string) {
    if (m.attempts?.some(a => a.cause === cause && a.status !== "not-sent")) throw Error("DUPLICATE_STOP");
    if (m.attempts?.some(a => a.status === "unknown")) throw Error("UNRESOLVED_TURN");
  }

  async authorize(id: string, cause: string, limit: number, repeat: number,
    approve: (action: string, details: unknown) => Promise<void>, seconds?:number) {
    if(seconds!==undefined && (!Number.isSafeInteger(seconds) || seconds<1 || seconds>86400)) throw Error("INVALID_DEADLINE");
    if (![limit, repeat].every(n => Number.isSafeInteger(n) && n > 0 && n <= 100)) throw Error("INVALID_LIMIT");
    const recipient = await this.host.refresh();
    if (!recipient) throw Error("MANUAL_ONLY");
    const window=seconds===undefined?{}:{deadline:Date.now()+1000*seconds};
    const proposal = () => {
      if(window.deadline!==undefined && Date.now()>=window.deadline) throw Error("DEADLINE_EXPIRED");
      const plan = propose(this.k, this.log, id, cause);
      const m = this.k.missions.read(id);
      this.guard(m, cause);
      const { used } = usage(m.attempts);
      return { ...this.review(plan, recipient), ...window, used, additional: limit, ceiling: used + limit, repeat };
    };
    const review = proposal();
    const authorization = digest(review);
    await approve("automatic", review);
    if (await this.host.refresh() !== recipient) throw Error("CAPABILITY_CHANGED");
    const { plan } = review;
    return this.k.missions.change({ id, head: plan.head }, randomUUID(), ["automatic", authorization], m => {
      if (digest(proposal()) !== authorization) throw Error("STALE_APPROVAL");
      m.grant = { ...window, initial: cause, authorization, recipient, head: m.head + 1, mandate: plan.mandate,
        session: plan.session, limit: review.ceiling, repeat };
    });
  }

  private checkRepetition(limits: ReturnType<typeof usage>) {
    if (limits.equivalent >= limits.repeat) throw Error("REPETITION_LIMIT: inspect the failure or change relevant inputs");
  }

  private policy(m: Mission, grant: Grant | undefined, review: Review) {
    if (m.grant?.authorization !== grant?.authorization) throw Error("STALE_APPROVAL");
    const limits = usage(m.attempts, grant, review.plan.signature);
    this.checkRepetition(limits);
    if (!grant) return;
    const { plan, recipient } = review;
    if (grant.head !== m.head || plan.session !== grant.session || recipient !== grant.recipient ||
        plan.mandate !== grant.mandate || plan.style !== "brief") throw Error("REAUTHORIZE");
    const previous = m.attempts?.filter(a => a.grant === grant.authorization && a.status !== "not-sent").at(-1);
    if (previous ? previous.event !== plan.event : grant.initial !== plan.cause) throw Error("UNRELATED_STOP");
    if (limits.used >= grant.limit) throw Error("BUDGET_EXHAUSTED");
  }

  async send(id: string, cause: string, approve: Approve, style = "brief") {
    const state = this.k.missions.read(id);
    this.guard(state, cause);
    const grant = state.grant;
    const checkDeadline=()=>{
      if(grant?.deadline!==undefined && Date.now()>=grant.deadline) throw Error("DEADLINE_EXPIRED");
    };
    checkDeadline();
    const plan = propose(this.k, this.log, id, cause, style);
    const recipient = await this.host.refresh();
    const manual = () => {
      checkDeadline();
      const state = this.k.missions.read(id);
      this.guard(state, cause);
      const current = propose(this.k, this.log, id, cause, style);
      if (digest(current) !== digest(plan)) throw Error("STALE_APPROVAL");
      this.checkRepetition(usage(state.attempts, state.grant, current.signature));
      return { status: "manual" as const, dispatched: false, prompt: plan.prompt,
        action: "Review and submit this instruction in the linked host session." };
    };
    if (!recipient) return manual();
    const review = this.review(plan, recipient);
    const approval = review.approval;
    this.policy(state, grant, review);
    if (!grant) await approve("continue", review);
    if (await this.host.refresh() !== recipient) return manual();
    const operation = randomUUID();
    const validate = (starting?: string) => {
      const current = propose(this.k, this.log, id, cause, style, starting);
      if (this.review(current, recipient).approval !== approval) throw Error("STALE_APPROVAL");
      checkDeadline();
      return current;
    };
    this.write(id, operation, m => {
      this.guard(m, cause);
      this.policy(m, grant, review);
      const { session, revision, mandate, target, signature } = validate();
      (m.attempts ??= []).push({ checkpoint: plan.checkpoint, operation, cause, recipient, session, revision, ruleSet: plan.ruleSet, mandate, target, signature,
        ...(grant && { grant: grant.authorization }), approval, interruptible: this.host.interruptible, reserved: new Date().toISOString(), status: "unknown" });
    });

    // Commit uncertainty first. Serialize only the start with control and mandate mutations.
    const abort = new AbortController();
    let result: Promise<TurnResult> | undefined;
    let denied: unknown;
    this.write(id, operation, m => {
      const attempt = m.attempts!.find(a => a.operation === operation)!;
      if (attempt.status !== "unknown") throw Error("ALREADY_RESOLVED");
      let current: Proposal;
      try { current = validate(operation); }
      catch (error) {
        denied = error;
        attempt.status = "not-sent";
        attempt.ended = new Date().toISOString();
        return;
      }
      try {
        result = this.host.start({ session: current.session, prompt: current.prompt, operation, recipient }, abort.signal);
      } catch { result = Promise.resolve({ status: "unknown" }); }
    });
    if (denied) throw denied;
    const receipt = await this.awaitReceipt(id, operation, result!, abort,grant?.deadline);
    if (receipt.status === "unknown" || (receipt.status === "cancelled" && !this.host.interruptible) || receipt.session !== plan.session ||
        (receipt.status === "finished" && !receipt.event)) return { operation, status: "unknown" as const };
    let recorded = false;
    this.write(id, operation, m => {
      if (m.attempts?.find(a => a.operation === operation)?.status !== "unknown") return;
      if (receipt.status === "finished" && (
        m.attempts?.some(a => a.event === receipt.event) ||
        this.log.list(id).some(e => e.kind === "claude-result" && e.eventId === receipt.event)
      )) return;
      recorded = true;
      const attempt: Attempt = m.attempts!.find(a => a.operation === operation)!;
      attempt.status = receipt.status;
      if (receipt.status === "cancelled") delete m.grant;
      attempt.ended = new Date().toISOString();
      if (receipt.status === "finished") {
        attempt.event = receipt.event;
        attempt.responseDigest = digest(receipt.response);
      }
    });
    return recorded ? { operation, ...receipt } : { operation, status: "unknown" as const };
  }
}
