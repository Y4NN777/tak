export function method(label: string) {
  if (label === "human") return { kind: "human" } as const;
  const file = /^vitest ((?:[\w][\w.-]*\/)*[\w][\w.-]*\.test\.[cm]?[jt]s)$/.exec(label)?.[1];
  return file ? { kind: "vitest", file } as const : { kind: "unsupported" } as const;
}

export type Outcome = "pass" | "fail" | "unavailable";

export function verdict(results: Outcome[]) {
  const pass = results.includes("pass");
  if (results.includes("fail")) return pass ? "contested" : "failed";
  return results.at(-1) === "pass" ? "satisfied" : "unknown";
}

export interface Result {
  outcome: Outcome;
  reason: string;
  report?: string;
  failures?: number[];
  exit?: number | null;
}

export interface Evidence extends Result {
  id: string;
  mission: string;
  criterion: string;
  revision: number;
  intentRevision: number;
  mandate: string;
  method: string;
  evidenceScope: string;
  artifact: string | null;
  actor: string;
  source: "vitest" | "human";
  recorded: string;
}

export interface Completion {
  id: string;
  mission: string;
  mandate: string;
  intentRevision: number;
  fingerprint: string;
  decidedAt: string;
  gaps: string[];
  criteria: Array<{ id: string; revision: number; artifact: string; evidence: string[]; status: "satisfied" }>;
}
