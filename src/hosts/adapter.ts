export interface HostTurnRequest {
  prompt: string;
  sessionId?: string;
}

export type HostTurnReceipt =
  | { host: "manual"; status: "manual-handoff"; prompt: string }
  | { host: "fake"; status: "accepted"; sessionId: string; response: string };

export interface HostAdapter {
  submitTurn(request: HostTurnRequest): Promise<HostTurnReceipt>;
}
