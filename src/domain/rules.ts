import { z } from "zod";
import { text } from "./intent.js";

export const sourceSchema = z.strictObject({
  origin: z.enum(["prompt", "correction", "history", "import", "agent", "tool"]),
  content: text,
  restricted: z.boolean().default(false),
});
export type Source = z.output<typeof sourceSchema> & { id: string; mission: string; revision: number };

export const ruleSchema = z.strictObject({
  key: text, value: text,
  scope: z.enum(["mission", "project", "profile"]),
  subject: text.default("*"),
  kind: z.enum(["obligation", "preference", "assumption"]).default("obligation"),
  exclusive: z.boolean().default(true),
});
export type Rule = z.output<typeof ruleSchema>;
export interface Decision {
  id: string;
  source: string;
  mission: string;
  revision: number;
  status: "candidate" | "confirmed" | "revoked" | "rejected";
  actor: string;
  recorded: string;
  effective: string | null;
  revoked: string | null;
  rule: Rule;
}
