import { randomUUID } from "node:crypto";
import type { Agent } from "../ports/native.js";
import type { Session, Sessions } from "../ports/interactive.js";
import type { ObservationLog } from "../ports/observations.js";
import type { decodeHook } from "../hosts/hooks.js";
import type { Knowledge } from "./knowledge.js";
import { digest } from "./missions.js";
import { assess } from "./verification.js";

type Approve = (action:string,details:unknown) => Promise<void>;

export class Interactive {
  constructor(private k:Knowledge,private sessions:Sessions,private log:ObservationLog) {}

  list() { return this.sessions.list(); }

  private find(agent:Agent,session:string) {
    return this.list().find(item => item.agent === agent && item.session === session);
  }

  private plan(id:string, item:Session) {
    const { instruction,mission } = this.k.view(id);
    const view = assess(this.k,id);
    if (!instruction || !view.enabled || view.unresolved || view.completion || mission.grant) throw Error("INACTIVE");
    const { agent,session,generation,expires } = item;
    const { goal,rules,revision } = instruction;
    const confirmed = { id,head:mission.head,agent,session,generation,expires,scope:this.k.missions.scope,
      revision,goal,rules:rules.map(r => ({ id:r.id,revision:r.revision,rule:r.rule })) };
    const binding = { mission:id,approval:digest(confirmed),revision,ruleSet:digest(rules.map(r => [r.id,r.revision])) };
    const additionalContext = JSON.stringify({
      guidance:"Tak confirmed mission. Preserve satisfied criteria. Follow the user's current instructions. No additional permissions.",
      id,revision,goal,rules:confirmed.rules,next:view.next,
      status:view.criteria.map(c => [c.id,c.status]),
    });
    if (Buffer.byteLength(additionalContext)>6000) throw Error("INTERACTIVE_CONTEXT_LIMIT");
    return { confirmed,binding,additionalContext };
  }

  async attach(id:string,agent:Agent,session:string,approve:Approve) {
    const inspect = () => {
      const item = this.find(agent,session);
      if (!item || item.binding && item.binding.mission !== id) throw Error("SESSION_UNAVAILABLE");
      return {item,...this.plan(id,item)};
    };
    const review = this.k.missions.store.snapshot(inspect);
    await approve("attach",{ ...review.confirmed, additionalContext:review.additionalContext,
      policy:"Send this mandate with current criterion statuses on each user prompt until expiry or detachment." });
    return this.sessions.atomic(() => {
      const current = inspect();
      if (digest(current) !== digest(review)) throw Error("STALE_APPROVAL");
      current.item.binding = current.binding;
      delete current.item.pending;
      this.sessions.save(current.item);
      return current.binding;
    });
  }

  async detach(id:string,agent:Agent,session:string,approve:Approve) {
    const item = this.find(agent,session);
    if (item?.binding?.mission !== id) throw Error("SESSION_UNAVAILABLE");
    await approve("detach",item);
    return this.sessions.atomic(() => {
      if (digest(this.find(agent,session) ?? null) !== digest(item)) throw Error("STALE_APPROVAL");
      delete item.binding;
      delete item.pending;
      this.sessions.save(item);
      return { detached:true };
    });
  }

  handle(agent:Agent,event:ReturnType<typeof decodeHook>) {
    return this.sessions.atomic(() => {
      const { session,kind,turn } = event;
      const item = this.find(agent,session);
      if (kind === "SessionEnd") {
        this.sessions.remove(agent,session);
        return {};
      }
      if (!item || (kind === "SessionStart" && !event.compact)) {
        if (kind !== "Stop" && (item || this.list().length < 64)) this.sessions.save({
          agent,session,generation:randomUUID(),expires:Date.now()+8*3600_000,
        });
        return {};
      }
      if (!item.binding || kind === "SessionStart") return {};
      const { mission,revision,ruleSet,approval } = item.binding;
      let plan;
      try { plan = this.plan(mission,item); } catch { return {}; }
      if (approval !== plan.binding.approval) return {};
      const base = { schemaVersion:1 as const,mission,intentId:this.k.missions.read(mission).intentId,
        intentRevision:revision,ruleSet,sessionId:session,producerId:agent,receivedAt:new Date().toISOString() };
      if (kind === "Stop") {
        if (!item.pending || item.pending.turn !== turn) return {};
        const causeId = item.pending.id;
        this.log.insert({ ...base,kind:"interactive-stop",id:randomUUID(),eventId:"stop:"+causeId,
          causeId,payloadRef:digest([session,turn,causeId]) });
        delete item.pending;
        this.sessions.save(item);
        return {};
      }
      const id = randomUUID();
      const eventId = "prompt:"+digest([session,turn ?? id]);
      if (this.log.known(mission,agent,eventId)) return {};
      this.log.insert({ ...base,kind:"interactive-prompt",id,eventId,payloadRef:digest(plan.additionalContext) });
      item.pending = { id,turn };
      this.sessions.save(item);
      return { hookSpecificOutput:{hookEventName:kind,additionalContext:plan.additionalContext} };
    });
  }
}
