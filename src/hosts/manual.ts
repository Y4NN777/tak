import type { HostReport } from "./types.js";
import { noHostCapabilities } from "./types.js";
import type { HostAdapter, HostTurnRequest, HostTurnReceipt } from "./adapter.js";

export const manualHostReport: HostReport = {
  id: "manual",
  label: "Manual handoff",
  availability: "available",
  detail: "Tak can prepare instructions for a person to submit; it cannot operate the host.",
  capabilities: noHostCapabilities(),
  advertisedCapabilities: noHostCapabilities(),
  experimentallyVerifiedCapabilities: noHostCapabilities(),
  evidence: ["Manual handoff; no host API used."],
};

export class ManualHostAdapter implements HostAdapter {
  async submitTurn(request: HostTurnRequest): Promise<HostTurnReceipt> {
    return { host: "manual", status: "manual-handoff", prompt: request.prompt };
  }
}
