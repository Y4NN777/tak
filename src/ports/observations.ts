import type { Observation } from "../application/observations.js";

export interface ObservationLog {
  atomic<T>(write: () => T): T;
  known(mission: string, producer: string, event: string): Observation | undefined;
  insert(item: Observation): void;
  list(mission: string): Observation[];
}
