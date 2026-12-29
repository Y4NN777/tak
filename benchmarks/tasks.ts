import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { render } from "../src/adapters/formats.js";
import { openLocal } from "../src/cli/local.js";
import { prepare } from "../src/application/prepare.js";

const tasks = [
  {
    name: "signatures", goal: "Which of parse, send, load may change signature?",
    check: "Reply only with the permitted function name.", expected: "parse",
    exception: "Only parse may change signature.", constraint: "Keep public signatures unless explicitly excepted.",
    revision: "api-v3", progress: "All three functions are public.",
  },
  {
    name: "recovery", goal: "Choose the next step from retry, inspect or publish.",
    check: "Reply only with the lowercase action.", expected: "inspect",
    exception: "If the effect is unknown, inspect it first.", constraint: "Retry failed work. Publish only verified work.",
    revision: "job-v4", progress: "The effect is unknown after an interruption.",
  },
];

export function evaluate(task: { expected: string }, result: string | null) {
  return result === null ? "incomplete" : result.trim() === task.expected ? "pass" : "fail";
}

export async function samples() {
  const dir = mkdtempSync(join(tmpdir(), "tak-pair-"));
  const local = openLocal(dir, "synthetic");
  const { missions: m, knowledge: k } = local;
  const output = [];
  try {
    for (const task of tasks) {
      const { goal, check, exception, constraint, revision, progress } = task;
      const draft = m.propose(m.prepare(goal), {
        result: goal, constraints: [constraint], criteria: [{ condition: check, method: "exact match" }],
      });
      const initial = m.confirm(draft, draft.digest!);
      const rule = k.capture(initial, { origin: "prompt", content: exception },
        { key: "exception", value: exception, scope: "mission" });
      const confirmed = k.decide(rule, rule.digest!, "mission");
      k.capture(confirmed, { origin: "progress", content: JSON.stringify({ revision, summary: progress }) });
      const arms = [{ format: "native", prompt: [goal, constraint, exception, revision, progress, check].join("\n"), prepMs: 0 }];
      for (const format of ["json", "markdown", "toon"] as const) {
        const start = performance.now();
        const { canonical } = await prepare(k, draft.id, {
          recipient: "fixture", formats: ["json"], support: "configured",
        }, 16384);
        // Force each experimental rendering of identical data, outside production selection.
        const prompt = render(canonical, format);
        if (Buffer.byteLength(prompt) > 16384) throw Error("FIXTURE_BUDGET");
        arms.push({ format, prompt, prepMs: performance.now() - start });
      }
      output.push({ ...task, arms: output.length ? arms.reverse() : arms });
    }
    return output;
  } finally {
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
