import type { Agent } from "./native.js";

export interface Session {
  agent: Agent;
  session: string;
  generation: string;
  expires: number;
  binding?: { referenceReady?:boolean; mission:string; approval:string; revision:number; ruleSet:string };
  pending?: { id:string; turn:string | null };
}

export interface Sessions {
  atomic<T>(fn: () => T): T;
  list(): Session[];
  save(session: Session): void;
  remove(agent: Agent, session: string): void;
}
