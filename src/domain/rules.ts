import { z } from "zod";
import { text } from "./intent.js";

export const progressSchema = z.strictObject({ revision: text, summary: text });

export const sourceSchema = z.strictObject({
  origin: z.enum(["prompt", "correction", "history", "import", "agent", "tool", "progress"]),
  content: text,
  evidence: z.strictObject({ example: text, counterexample: text }).optional(),
  restricted: z.boolean().default(false),
}).refine(s => {
  if (s.evidence && (s.origin !== "correction" || s.restricted ||
      s.evidence.example.trim() === s.evidence.counterexample.trim())) return false;
  if (s.origin !== "progress" || s.restricted) return true;
  try { return progressSchema.safeParse(JSON.parse(s.content)).success; }
  catch { return false; }
});
export type Source = z.output<typeof sourceSchema> & { id: string; mission: string; revision: number };

export const ruleSchema = z.strictObject({
  key: text, value: text,
  scope: z.enum(["mission", "project", "profile"]),
  subject: text.default("*"),
  kind: z.enum(["obligation", "preference", "assumption"]).default("obligation"),
  exclusive: z.boolean().default(true),
  supersedes: z.uuid().optional(),
});
export type Rule = z.output<typeof ruleSchema>;
export interface Decision {
  id: string;
  source: string;
  sourceRevision: number;
  mission: string;
  revision: number;
  status: "candidate" | "confirmed" | "revoked" | "rejected";
  actor: string;
  recorded: string;
  effective: string | null;
  revoked: string | null;
  rule: Rule;
}

export function validateException(rule: Rule, decisions: Decision[]) {
  if (!rule.supersedes) return;
  const target = decisions.find(d => d.id === rule.supersedes && d.status === "confirmed");
  const rank = { mission: 0, project: 1, profile: 2 };
  if (!target || rule.key !== target.rule.key || rule.kind !== target.rule.kind ||
      rank[rule.scope] > rank[target.rule.scope] ||
      (target.rule.subject !== "*" && rule.subject !== target.rule.subject)) {
    throw Error("INVALID_SUPERSESSION");
  }
}

export function resolve(decisions: Decision[], subject: string, corrections: Set<string>) {
  const applicable = decisions.filter(d => subject === "*" || d.rule.subject === "*" || d.rule.subject === subject);
  // A named exception hides its parent only for that subject. A full
  // inspection needs both the general rule and its exceptions.
  const hidden = new Map<string, Set<string>>();
  for (const { status, rule } of applicable) {
    if (status !== "confirmed" || !rule.supersedes) continue;
    const subjects = hidden.get(rule.supersedes) ?? new Set<string>();
    subjects.add(rule.subject);
    hidden.set(rule.supersedes, subjects);
  }
  const excluded = (id: string, name: string) =>
    hidden.get(id)?.has("*") || hidden.get(id)?.has(name);
  const visible = applicable.filter(d =>
    !excluded(d.id, subject === "*" ? d.rule.subject : subject) &&
    (d.status === "confirmed" || d.status === "candidate"));
  const rules = visible.filter(d => d.status === "confirmed");
  const relations = [];
  const conflicts = [];
  for (const [index, a] of visible.entries()) {
    for (const b of visible.slice(index + 1)) {
      if (a.rule.key !== b.rule.key || a.rule.kind !== b.rule.kind) continue;
      const overlap = a.rule.subject === "*" ? b.rule.subject : a.rule.subject;
      if (b.rule.subject !== "*" && b.rule.subject !== overlap) continue;
      if (excluded(a.id, overlap) || excluded(b.id, overlap)) continue;
      const pair = { left: a.id, right: b.id, sources: [a.source, b.source] };
      if (a.rule.value === b.rule.value) {
        relations.push({ ...pair, kind: "duplicate" });
      } else if (a.rule.exclusive || b.rule.exclusive) {
        relations.push({ ...pair, kind: "conflict" });
        if (corrections.has(b.source)) relations.push({ ...pair, kind: "possible-obsolescence" });
        if (a.status === "confirmed" && b.status === "confirmed") conflicts.push(pair);
      }
    }
  }
  return { rules, conflicts, relations };
}
