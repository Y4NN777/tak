import type { Evidence } from "../domain/verification.js";
import type { Decision, Source } from "../domain/rules.js";
export interface Boundary {
  owner: string;
  project: string;
}

export interface Receipt {
  id: string;
  head: number;
  digest?: string;
  source?: string;
  decision?: string;
}

export interface Store {
  evidence(mission: string): Evidence[];
  attach(item: Evidence): void;
  finishCheck(item: Evidence): void;
  snapshot<T>(read: () => T): T;
  sources(mission: string): Source[];
  decisions(scope: Boundary, mission: string): Decision[];
  dependentContexts(source: string): string[];
  dependents(source: string): Array<{ id: string; revision: number }>;
  forget(mission: string, source: string, revision: number): void;
  addSource(source: Source): void;
  putDecision(decision: Decision): void;
  load(scope: Boundary, id: string): unknown;
  save(scope: Boundary, id: string, state: object): void;
  write(scope: Boundary, request: string, input: unknown, operation: () => Receipt): Receipt;
}
