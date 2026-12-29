export interface HostCapabilities {
  observe: boolean;
  readContext: boolean;
  interceptSubmission: boolean;
  submitTurn: boolean;
  resume: boolean;
  stop: boolean;
  replaceContext: boolean;
  nativeInference: boolean;
  idempotentSubmit: boolean;
}

export type HostAvailability = "available" | "unavailable" | "test-only";

export interface HostReport {
  id: "manual" | "fake" | "claude-code" | "codex";
  label: string;
  availability: HostAvailability;
  detail: string;
  capabilities: HostCapabilities;
  advertisedCapabilities: HostCapabilities;
  experimentallyVerifiedCapabilities: HostCapabilities;
  evidence: string[];
  version?: string;
}

export function noHostCapabilities(): HostCapabilities {
  return {
    observe: false,
    readContext: false,
    interceptSubmission: false,
    submitTurn: false,
    resume: false,
    stop: false,
    replaceContext: false,
    nativeInference: false,
    idempotentSubmit: false,
  };
}
