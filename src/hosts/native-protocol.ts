import { z } from "zod";
import type { Agent, NativeReceipt } from "../ports/native.js";
import { parseTerminal } from "./claude-code.js";

const final = z.object({
  id: z.string().min(1).max(128), type: z.literal("agent_message"),
  phase: z.literal("final_answer").optional(), text: z.string().trim().min(1),
});

// Never include untrusted host output in parse errors.
export function receive(agent: Agent, output: string): NativeReceipt {
  try {
    if (agent === "claude") {
      const result = parseTerminal(output, "native");
      if (!result.result.trim()) throw Error();
      return { session: result.session_id, event: result.uuid, response: result.result };
    }
    const frames = output.trim().split("\n").map(line => JSON.parse(line));
    if (frames[0].type !== "thread.started" || frames[1].type !== "turn.started" ||
        frames.at(-1).type !== "turn.completed") throw Error();
    const session = z.uuid().parse(frames[0].thread_id);
    let receipt: NativeReceipt | undefined;
    for (const frame of frames.slice(2, -1)) {
      if (frame.type !== "item.completed" || receipt) throw Error();
      const item = frame.item;
      if (item.type === "reasoning" || (item.type === "agent_message" && item.phase === "commentary")) continue;
      const message = final.parse(item);
      receipt = { session, event: session + ":" + message.id, response: message.text };
    }
    if (!receipt) throw Error();
    return receipt;
  } catch { throw Error("INVALID_NATIVE_RECEIPT"); }
}
