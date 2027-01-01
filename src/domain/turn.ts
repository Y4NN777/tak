export interface Attempt {
  repair?: { max:number; repeat:number; number:number; checks:string[]; reason:string };
  editInputs?: Array<{ file:string; before:string }>;
  edits?: Array<{ file:string; before:string; after:string }>;
  edit?: { file: string; before: string; after: string };
  checkpoint?: { cursor: string | null; promptDigest: string; criteria: Array<{
    id: string; status: string; artifact: string | null; evidence: string[];
  }> };
  grant?: string;
  interruptible: boolean;
  stopRequested?: string;
  operation: string;
  cause: string;
  session: string;
  revision: number;
  ruleSet: string;
  mandate: string;
  target: string;
  signature: string;
  approval: string;
  recipient: string;
  reserved: string;
  status: "unknown" | "finished" | "cancelled" | "failed" | "not-sent";
  inspection?: { actor: string; reference: string };
  ended?: string;
  event?: string;
  responseDigest?: string;
}

export interface Grant {
  deadline?: number;
  initial: string;
  authorization: string;
  session: string;
  recipient: string;
  mandate: string;
  head: number;
  limit: number;
  repeat: number;
}

export function usage(attempts: Attempt[] = [], grant?: Grant, signature?: string | null) {
  const used = attempts.filter(a => a.grant && a.status !== "not-sent").length;
  const equivalent = attempts.filter(a => a.signature === signature && (a.status === "finished" || a.status === "failed")).length;
  const repeat = grant?.repeat ?? 2;
  const reason = attempts.some(a => a.status === "unknown") ? "unresolved-turn" :
    grant?.deadline!==undefined && Date.now()>=grant.deadline ? "deadline-expired" :
    grant && used >= grant.limit ? "budget-exhausted" : equivalent >= repeat ? "repetition-limit" : null;
  return { used, limit: grant?.limit ?? null, repeat, equivalent, reason };
}

export function repairUsage(attempts:Attempt[] = []) {
  const rounds = attempts.filter(a=>a.repair);
  const latest = rounds.at(-1);
  if (!latest?.repair) return null;
  const {max,repeat,reason} = latest.repair;
  const consumed = rounds.filter(a=>a.status!=="not-sent");
  return {
    run:latest.grant, max, repeat,
    used:consumed.filter(a=>a.grant===latest.grant).length, total:consumed.length,
    reason:latest.inspection ? "reconciled" : reason,
  };
}
