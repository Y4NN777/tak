import { randomUUID } from "node:crypto";
import type { Receipt } from "../ports/store.js";
import { Knowledge } from "./knowledge.js";
import { digest } from "./missions.js";
import { ruleSchema } from "../domain/rules.js";

type Infer = (content: string, signal: AbortSignal) => Promise<unknown>;

// Conservative local interpretation for the reference fixture. Unknown text stays verbatim.
export const interpret: Infer = async (content) => {
  const scope = /\b(this project|project-wide|ce projet)\b/i.test(content) ? "project" : "mission";
  const subject = /(?:except|sauf|only for)\s+`?([\w.]+)/i.exec(content)?.[1] ?? "*";
  const api = /\b(api|public signatures?)\b/i.test(content);
  const preserve = /preserv|préserv|keep|do not change|don't change|unchanged|intact|ne pas modifier/i.test(content);
  const change = /change|modify|modifier|breaking/i.test(content);
  if (api && (preserve || change)) {
    return { scope, subject, key: "api.signature", value: preserve ? "preserve" : "change" };
  }
  const value = content.trim().replace(/\s+/g, " ");
  return { scope, subject, key: value.toLowerCase(), value, exclusive: false };
};

export class Discovery {
  private busy = false;
  constructor(
    private readonly knowledge: Knowledge,
    private readonly infer: Infer = interpret,
    private readonly timeoutMs = 3000,
  ) {}

  async run(ref: Receipt, parent?: AbortSignal) {
    if (this.busy) throw Error("LIMIT_REACHED");
    const m = this.knowledge.missions;
    const read = () => {
      const mission = m.read(ref.id);
      if (mission.disabled || mission.paused || mission.cancelled) throw Error("DISABLED");
      if (ref.head !== mission.head) throw Error("STALE_REVISION");
      const source = m.store.sources(ref.id).find(s => s.id === ref.source);
      if (!source || source.restricted || !["prompt", "history", "correction"].includes(source.origin)) {
        throw Error("UNAUTHORIZED_SOURCE");
      }
      return { source, snapshot: digest([source.revision, m.confirmed(ref.id)]) };
    };
    const { source, snapshot } = read();
    const deadline = AbortSignal.timeout(this.timeoutMs);
    const signal = parent ? AbortSignal.any([parent, deadline]) : deadline;
    signal.throwIfAborted();
    this.busy = true;
    // Retain the slot if a provider ignores cancellation, but unblock the caller.
    const task = Promise.resolve().then(() => {
      signal.throwIfAborted();
      return this.infer(source.content, signal);
    }).finally(() => { this.busy = false; });
    let cancel!: () => void;
    const aborted = new Promise<never>((_, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener("abort", cancel, { once: true });
    });
    try {
      const rule = ruleSchema.parse(await Promise.race([task, aborted]));
      signal.throwIfAborted();
      return m.change(ref, randomUUID(), ["discover", source.id, rule], state => {
        if (read().snapshot !== snapshot) throw Error("STALE_REVISION");
        return this.knowledge.addCandidate(state, source.id, rule);
      });
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  }
}
