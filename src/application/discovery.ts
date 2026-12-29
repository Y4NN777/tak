import { randomUUID } from "node:crypto";
import type { Receipt } from "../ports/store.js";
import { Knowledge } from "./knowledge.js";
import { digest } from "./missions.js";
import { ruleSchema } from "../domain/rules.js";

type Infer = (content: string, signal: AbortSignal) => Promise<unknown>;

// Conservative local interpretation for the reference fixture. Unknown text stays verbatim.
export const interpret: Infer = async (content) => {
  const scope = /\b(this project|project-wide|ce projet)\b/i.test(content) ? "project" : "mission";
  // Only reduce a whole, recognized instruction. A partial match can drop a
  // negation, an exception, or another obligation in the same sentence.
  const phrase = content.trim().replace(/\s+/g, " ").replace(/[.!]$/, "")
    .replace(/ (in this project|for this task|dans ce projet)$/i, "");
  const subject = / only for `?([\w.]+)`?$/i.exec(phrase);
  const action = subject ? phrase.slice(0, subject.index) : phrase;
  const preserve = /^(?:always )?(?:preserve|keep|do not (?:change|modify)|don['’]t (?:change|modify)|never change|never modify) (?:the )?(?:public )?(?:api|signatures?)$/i;
  const equivalents = /^(?:leave public signatures intact|no breaking API changes|ne (?:pas|jamais) modifier l['’]API)$/i;
  const change = /^(?:change|modify) (?:the )?(?:public )?(?:api|signatures?)$/i;
  if (preserve.test(action) || equivalents.test(action) || change.test(action)) {
    return { scope, subject: subject?.[1] ?? "*", key: "api.signature", value: change.test(action) ? "change" : "preserve" };
  }
  const value = content.trim().replace(/\s+/g, " ");
  return { scope, subject: "*", key: value.toLowerCase(), value: content, exclusive: false };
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
