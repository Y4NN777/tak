import type { HostReport } from "./types.js";
import { noHostCapabilities } from "./types.js";
import type { HostAdapter, HostTurnRequest, HostTurnReceipt } from "./adapter.js";

export const fakeHostReport: HostReport = {
  id: "fake",
  label: "Fake host (tests only)",
  availability: "test-only",
  detail: "Deterministic fixture; it is not evidence of native host capability.",
  capabilities: {
    ...noHostCapabilities(),
    submitTurn: true,
    resume: true,
  },
  advertisedCapabilities: noHostCapabilities(),
  experimentallyVerifiedCapabilities: noHostCapabilities(),
  evidence: ["Fixture declaration; not a real host probe."],
};

export class FakeHostAdapter implements HostAdapter {
  private nextSession = 1;

  async submitTurn(request: HostTurnRequest): Promise<HostTurnReceipt> {
    const sessionId = request.sessionId ?? `fake-session-${this.nextSession++}`;
    return {
      host: "fake",
      status: "accepted",
      sessionId,
      response: "Fake host accepted the turn.",
    };
  }
}
