import { it, expect } from "vitest";
import { evaluate, samples } from "../benchmarks/tasks.js";

it("matches the same criterion across all arms without hiding incomplete or wrong answers", async () => {
  for (const task of await samples()) {
    expect(task.arms.map(a => a.format).sort()).toEqual(["json", "markdown", "native", "toon"]);
    for (const arm of task.arms) {
      expect(arm.prompt).toContain(task.goal);
      expect(arm.prompt).toContain(task.check);
      expect(arm.prompt).toContain(task.exception);
      expect(arm.prompt).not.toContain("obsolete");
    }
    expect(evaluate(task, task.expected)).toBe("pass");
    expect(evaluate(task, "wrong")).toBe("fail");
    expect(evaluate(task, null)).toBe("incomplete");
  }
});
