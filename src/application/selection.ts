import { z } from "zod";
import { formats, render, type Format } from "../adapters/formats.js";

export const profileSchema = z.strictObject({
  recipient: z.string().regex(/^[a-zA-Z0-9._-]{1,80}$/),
  support: z.enum(["configured", "verified"]),
  formats: z.array(z.enum(formats)).min(1).max(formats.length),
  tokenizer: z.literal("o200k_base").optional(),
  maxTokens: z.int().positive().optional(),
}).refine(p => !p.maxTokens || p.tokenizer);

function hasTable(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (!Array.isArray(value)) return Object.values(value).some(hasTable);
  if (value.length < 2) return false;
  const keys = (row: unknown) => row && typeof row === "object" && !Array.isArray(row)
    && Object.values(row).every(v => v === null || typeof v !== "object")
    ? JSON.stringify(Object.keys(row)) : undefined;
  const first = keys(value[0]);
  return !!first && value.every(row => keys(row) === first);
}

// Only used by the short-lived operator process, outside SQLite transactions.
async function loadTokenizer() {
  const { Tiktoken } = await import("js-tiktoken/lite");
  const ranks = await import("js-tiktoken/ranks/o200k_base");
  return new Tiktoken(ranks.default);
}
let tokenizer: ReturnType<typeof loadTokenizer> | undefined;

export async function select(data: unknown, input: unknown, maxBytes = 1_048_576) {
  const profile = profileSchema.parse(input);
  const measured = profile.tokenizer ? await (tokenizer ??= loadTokenizer()) : null;
  const counts: Partial<Record<Format, number>> = {};
  const choices = [];
  let tooLarge = false;
  for (const format of formats) {
    if (!profile.formats.includes(format)) continue;
    if (format === "toon" && (!measured || !hasTable(data))) continue;
    let payload: string;
    try { payload = render(data, format); }
    catch { continue; }
    const bytes = Buffer.byteLength(payload);
    if (bytes > maxBytes) { tooLarge = true; continue; }
    const tokens = measured?.encode(payload, [], []).length ?? null;
    if (tokens !== null) counts[format] = tokens;
    if (format === "toon" && measured && tokens !== null) {
      counts.json ??= measured.encode(render(data, "json"), [], []).length;
      if (tokens >= counts.json) continue;
    }
    if (profile.maxTokens && tokens !== null && tokens > profile.maxTokens) {
      tooLarge = true;
      continue;
    }
    choices.push({ format, payload, bytes, tokens });
  }
  // Stable order breaks ties. Without comparable counts prefer the established JSON contract.
  const best = choices.sort((a, b) => (a.tokens ?? 0) - (b.tokens ?? 0))[0];
  if (!best) throw Error(tooLarge ? "INSUFFICIENT_CONTEXT" : "UNSUPPORTED_FORMAT");
  const encoder = best.format === "toon" ? "@toon-format/toon@4.4.0" : "tak-v1";
  return { ...best, counts, profile, encoder, fidelity: "verified" as const };
}
