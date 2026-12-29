import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { reviseGoal, text, type Mission } from "../domain/intent.js";
import type { Boundary, Store, Receipt } from "../ports/store.js";

export type Head = Pick<Receipt, "id" | "head">;

export function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

// Construct only with a trusted operator boundary. Host operations never get this interface.
export class Missions {
  readonly scope: Boundary;
  constructor(readonly store: Store, owner: string, project: string,
    readonly measure: (root: string, scope: string, test?: string, editing?: readonly string[]) => string | null = () => null) {
    this.scope = { owner: text.parse(owner), project: text.parse(project) };
  }

  prepare(original: string, request: string = randomUUID()) {
    text.parse(original);
    return this.store.write(this.scope, request, ["prepare", original], () => {
      const state: Mission = {
        id: randomUUID(), intentId: randomUUID(), goalId: randomUUID(),
        original, head: 1, versions: [],
      };
      this.store.save(this.scope, state.id, state);
      return { id: state.id, head: state.head };
    });
  }

  read(id: string) {
    return this.store.load(this.scope, id) as Mission;
  }

  inspect(id: string) {
    return this.store.snapshot(() => {
      const state = this.read(id);
      return { ...state, active: state.versions.at(-1), ...this.receipt(state) };
    });
  }

  private receipt(state: Mission): Receipt {
    const { id, head, proposal } = state;
    return { id, head, ...(proposal && { digest: digest([this.scope, id, head, proposal, this.confirmed(id)]) }) };
  }

  change({ id, head }: Head, request: string, command: readonly [string, ...unknown[]], update: (m: Mission) => Partial<Receipt> | void) {
    return this.store.write(this.scope, request, [id, head, command], () => {
      const state = this.read(id);
      if (state.head !== head) throw Error("STALE_REVISION");
      if (state.cancelled && command[0] !== "revoke") throw Error("CANCELLED");
      const extra = update(state);
      state.head++;
      this.store.save(this.scope, id, state);
      return { ...this.receipt(state), ...extra };
    });
  }

  // Classify a proposal only. A strategy never grants execution authority.
  assess(id: string, proposal: unknown) {
    if (!this.inspect(id).active) return "requires-confirmation";
    return z.strictObject({ strategy: text }).safeParse(proposal).success
      ? "strategy-only" : "requires-confirmation";
  }

  link(ref: Head, session: string, request: string = randomUUID()) {
    return this.change(ref, request, ["link", session], m => {
      const sessions = m.sessions ??= [];
      if (!sessions.includes(session)) sessions.push(text.parse(session));
    });
  }

  propose(ref: Head, input: unknown, request: string = randomUUID()) {
    return this.change(ref, request, ["propose", input], state => {
      state.proposal = reviseGoal(input, state.versions.at(-1)?.goal, state.proposal, randomUUID);
    });
  }

  confirmed(id: string) {
    return this.store.decisions(this.scope, id).filter(d => d.status === "confirmed").map(d => d.id);
  }

  confirm(ref: Head, approval: string, request: string = randomUUID()) {
    return this.change(ref, request, ["confirm", approval], state => {
      if (!state.proposal || this.receipt(state).digest !== approval) throw Error("STALE_APPROVAL");
      state.versions.push({
        decisions: this.confirmed(state.id),
        revision: state.versions.length + 1, parent: state.versions.at(-1)?.revision ?? null,
        actor: this.scope.owner, confirmedAt: new Date().toISOString(), goal: state.proposal,
      });
      delete state.proposal;
    });
  }
}
