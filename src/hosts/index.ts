import { inspectClaudeCode } from "./claude-code.js";
import { fakeHostReport } from "./fake.js";
import { manualHostReport } from "./manual.js";
import type { HostReport } from "./types.js";

export function listHostReports(): HostReport[] {
  return [manualHostReport, fakeHostReport, inspectClaudeCode()];
}
