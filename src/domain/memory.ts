import { z } from "zod";

export const fieldSchema=z.enum(["prompt","reply","summary","action","result"]);
export const modeSchema=z.enum(["A","B","C","D"]);
export type Field=z.infer<typeof fieldSchema>;
export type InputField=Exclude<Field,"summary">;

export function plan(mode:string,requested:string[],denied:string[]):Field[] {
  const fields=z.array(fieldSchema).max(5);
  const selected=fields.parse(requested);
  const excluded=fields.parse(denied);
  if(mode!=="D" && selected.length) throw Error("CUSTOM_FIELDS_REQUIRE_D");
  const choices:Record<z.infer<typeof modeSchema>,Field[]>={
    A:[],B:["prompt","summary"],C:["prompt","reply","action","result"],D:selected,
  };
  return [...new Set(choices[modeSchema.parse(mode)])].filter(field=>!excluded.includes(field)
    && !(field==="summary" && excluded.includes("reply")));
}

export interface Entry {
  field:Field;
  coverage:"observed"|"filtered"|"unavailable"|"denied";
  content?:string;
}

// Whole-field rejection. This is a guard against common credentials, not a secret classifier.
const sensitive=/(?:bearer\s|authorization|(?:api[-_ ]?key|password|passwd|secret|token|cookie)["']?\s*[:=]|-----BEGIN [\w ]*PRIVATE KEY|gh[pousr]_|github_pat_|sk-[\w-]{8}|AKIA[A-Z0-9]{16}|:\/\/[^/\s]+:[^/\s]+@)/i;

export function projectEvent(fields:Field[],input:InputField,value:unknown):Entry {
  const field=input==="reply" && !fields.includes(input) && fields.includes("summary") ? "summary":input;
  if(!fields.includes(field)) return {field,coverage:"denied"};
  if(typeof value!=="string" || !value.trim()) return {field,coverage:"unavailable"};
  if(Buffer.byteLength(value)>8192 || /[\x00-\x08\x0b-\x1f\x7f]/.test(value.replaceAll("\r","")) || sensitive.test(value))
    return {field,coverage:"filtered"};
  if(field!=="summary") return {field,coverage:"observed",content:value};
  const signals=[
    value.includes("?") && "question",
    /\b(blocked|failed|error)\b/i.test(value) && "problem mentioned",
    /\b(done|completed|passed)\b/i.test(value) && "completion mentioned",
  ].filter(Boolean);
  return {field,coverage:"observed",content:signals.join(", ") || "reply received"};
}
