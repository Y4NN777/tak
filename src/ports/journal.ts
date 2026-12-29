export type Delivery = "not-sent" | "unknown" | "delivered";
export interface Journal {
  reserve(id: string): void;
  acknowledge(id: string, fingerprint: string): void;
  atomic<T>(write: () => T): T;
  insert(mission: string, id: string, prepared: string, fingerprint: string, sources: string[]): void;
  get(mission: string, id: string): {
    prepared: string | null; fingerprint: string; created: string; delivery: Delivery;
    acknowledged: string | null; receipt: string | null;
  };
}
