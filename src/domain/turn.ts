export interface Attempt {
  grant?: string;
  operation: string;
  cause: string;
  session: string;
  revision: number;
  mandate: string;
  target: string;
  signature: string;
  approval: string;
  recipient: string;
  reserved: string;
  status: "unknown" | "finished" | "cancelled" | "not-sent";
  ended?: string;
  event?: string;
  responseDigest?: string;
}

export interface Grant {
  authorization: string;
  session: string;
  recipient: string;
  mandate: string;
  head: number;
  limit: number;
  repeat: number;
}

export function usage(attempts: Attempt[] = [], grant?: Grant) {
  const used = attempts.filter(a => a.grant && a.status !== "not-sent").length;
  const reason = attempts.some(a => a.status === "unknown") ? "unresolved-turn" :
    grant && used >= grant.limit ? "budget-exhausted" : null;
  return { used, limit: grant?.limit ?? null, repeat: grant?.repeat ?? 2, reason };
}
