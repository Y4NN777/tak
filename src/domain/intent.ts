import type { Attempt, Grant } from "./turn.js";
import type { Completion } from "./verification.js";
import { z } from "zod";

export const text = z.string().max(4096).refine(v => v.trim().length > 0);
export const editable = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,95}\.ts$/);
export const sourcePath = z.string().max(240).refine(path => {
  const parts = path.split("/");
  return editable.safeParse(parts.pop()).success && parts.every(name =>
    /^[A-Za-z][A-Za-z0-9_-]*$/.test(name) && !/^(node_modules|tests?|__tests__)$/i.test(name));
});
export const batchPaths = z.array(sourcePath).min(2).max(8)
  .refine(paths => new Set(paths).size === paths.length);
export const goalSchema = z.strictObject({
  editableFiles: batchPaths.optional(),
  editableFile: editable.optional(),
  result: text,
  constraints: z.array(text).max(64).default([]),
  assumptions: z.array(text).max(64).default([]),
  criteria: z.array(z.strictObject({
    id: z.uuid().optional(), revision: z.int().positive().optional(),
    condition: text, method: text, evidenceScope: text.default("current goal artifacts"),
  })).min(1).max(64),
}).refine(goal => !(goal.editableFile && goal.editableFiles));

export function reviseGoal(input: unknown, active: Goal | undefined, draft: Goal | undefined, newId: () => string) {
  const goal = goalSchema.parse(input);
  const used = new Set<string>();
  const criteria = goal.criteria.map(({ id, condition, method, evidenceScope }) => {
    const old = active?.criteria.find(item => item.id === id) ?? draft?.criteria.find(item => item.id === id);
    if (id && (!old || used.has(id))) throw Error("INVALID_CRITERION");
    if (id) used.add(id);
    const unchanged = old && old.condition === condition && old.method === method
      && old.evidenceScope === evidenceScope;
    const revision = unchanged ? old.revision : (old?.revision ?? 0) + 1;
    return { id: id ?? newId(), revision, condition, method, evidenceScope };
  });
  return { ...goal, criteria };
}

export type Goal = Omit<z.output<typeof goalSchema>, "criteria"> & {
  criteria: Array<Required<z.output<typeof goalSchema>["criteria"][number]>>;
};

export interface Version {
  revision: number;
  decisions: string[];
  parent: number | null;
  actor: string;
  confirmedAt: string;
  goal: Goal;
}

export interface Mission {
  recoveries?: Array<{ id: string; revision: number; at: string; context: string;
    parent: string; actor: string; assessment: string; retained: string[] }>;
  invalidations?: { revision: number; index: number; evidence: string }[];
  attempts?: Attempt[];
  grant?: Grant;
  completions?: Completion[];
  progressSource?: string;
  sessions?: string[];
  disabled?: boolean;
  paused?: boolean;
  cancelled?: boolean;
  id: string;
  head: number;
  intentId: string;
  goalId: string;
  original: string;
  versions: Version[];
  proposal?: Goal;
}
