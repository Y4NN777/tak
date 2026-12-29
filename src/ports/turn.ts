export type TurnResult =
  | { status: "finished"; session: string; event: string; response: string }
  | { status: "cancelled"; session: string }
  | { status: "unknown" };

export interface TurnHost {
  interruptible: boolean;
  refresh(): Promise<string | null>;
  // Initiate synchronously. Only settlement is asynchronous.
  start(turn: { session: string; prompt: string; operation: string; recipient: string },
    signal: AbortSignal): Promise<TurnResult>;
}
