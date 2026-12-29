export type Agent = "claude" | "codex";
export interface NativeReceipt {
  session: string;
  event: string;
  response: string;
}

export interface NativeHost {
  agent: Agent;
  executable: string;
  start(prompt: string, directory: string, signal: AbortSignal, file?: string | string[]): Promise<NativeReceipt>;
}
