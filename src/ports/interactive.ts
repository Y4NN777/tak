import type { Agent } from "./native.js";

export interface Checkpoint {
  id:string;
  approval:string;
  criteria:string[];
}

export interface Session {
  agent: Agent;
  session: string;
  generation: string;
  expires: number;
  binding?: { referenceReady?:boolean; mission:string; approval:string; revision:number; ruleSet:string };
  epoch?:string;
  alignment?:{id:string;operation:string;cursor:string;state:"queued"|"withdrawn"|"delivered"|"acknowledged"|"stale";promptId?:string;ackHead?:string|null};
  ambiguousStops?: boolean;
  acknowledged?: Checkpoint;
  pending?: { id:string; turn:string | null; snapshot?:Checkpoint };
}

export interface Sessions {
  atomic<T>(fn: () => T): T;
  list(): Session[];
  save(session: Session): void;
  remove(agent: Agent, session: string): void;
}
