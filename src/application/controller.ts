import { randomUUID } from "node:crypto";
import type { Mission } from "../domain/intent.js";
import type { Attempt } from "../domain/turn.js";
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

  private write(id: string, operation: string, change: (m: Mission) => void) {
    const service = this.k.missions;
    service.store.write(service.scope, randomUUID(), ["turn", id, operation], () => {
      const m = service.read(id);
      change(m);
      service.store.save(service.scope, id, m);
      return { id, head: m.head };
    });
  }

  private review(plan: Proposal, recipient: string): Review {
    return { plan, recipient, approval: digest([this.k.missions.scope, plan, recipient]) };
  }

  private guard(m: Mission, cause: string) {
    if (m.attempts?.some(a => a.cause === cause && a.status !== "not-sent")) throw Error("DUPLICATE_STOP");
    if (m.attempts?.some(a => a.status === "unknown")) throw Error("UNRESOLVED_TURN");
  }

  async send(id: string, cause: string, approve: Approve, style = "brief") {
    this.guard(this.k.missions.read(id), cause);
    const plan = propose(this.k, this.log, id, cause, style);
    const recipient = await this.host.refresh();
    const manual = { status: "manual" as const, dispatched: false, prompt: plan.prompt,
      action: "Review and submit this instruction in the linked host session." };
    if (!recipient) return manual;
    const review = this.review(plan, recipient);
    const approval = review.approval;
    await approve("continue", review);
    if (await this.host.refresh() !== recipient) return manual;
    const operation = randomUUID();
    const validate = () => {
      const current = propose(this.k, this.log, id, cause, style);
      if (this.review(current, recipient).approval !== approval) throw Error("STALE_APPROVAL");
      return current;
    };
    this.write(id, operation, m => {
      this.guard(m, cause);
      const { session, revision, mandate, target, signature } = validate();
      (m.attempts ??= []).push({ operation, cause, recipient, session, revision, mandate, target, signature,
        approval, reserved: new Date().toISOString(), status: "unknown" });
    });

    // Commit uncertainty first. Serialize only the start with control and mandate mutations.
    const abort = new AbortController();
    let result: Promise<TurnResult> | undefined;
    let denied: unknown;
    this.write(id, operation, m => {
      const attempt = m.attempts!.find(a => a.operation === operation)!;
      let current: Proposal;
      try { current = validate(); }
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
    const receipt = await result!.catch((): TurnResult => ({ status: "unknown" }));
    if (receipt.status === "unknown" || receipt.session !== plan.session ||
        (receipt.status === "finished" && !receipt.event)) return { operation, status: "unknown" as const };
    this.write(id, operation, m => {
      const attempt: Attempt = m.attempts!.find(a => a.operation === operation)!;
      attempt.status = receipt.status;
      attempt.ended = new Date().toISOString();
      if (receipt.status === "finished") {
        attempt.event = receipt.event;
        attempt.responseDigest = digest(receipt.response);
      }
    });
    return { operation, ...receipt };
  }
}
