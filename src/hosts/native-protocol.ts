import { z } from "zod";
import type { Agent, NativeReceipt } from "../ports/native.js";
import { parseTerminal } from "./claude-code.js";

const final = z.object({
  id: z.string().min(1).max(128), type: z.literal("agent_message"),
  phase: z.literal("final_answer").optional(), text: z.string().trim().min(1),
});

function claudeEdit(output: string, files: Set<string>) {
  const frames = output.trim().split("\n").map(line => JSON.parse(line));
  const last = frames.at(-1);
  if (last.subtype !== "success" || last.permission_denials.length ||
      frames[0].type !== "system" || frames[0].subtype !== "init" ||
      frames.some(f => f.session_id !== last.session_id)) throw Error();
  const pending = new Set<string>();
  const ids = new Set<string>();
  const edits = new Set<string>();
  for (const frame of frames.slice(1,-1)) {
    if (frame.type === "rate_limit_event") continue;
    if (frame.type !== "assistant" && frame.type !== "user") throw Error();
    for (const part of frame.message.content) {
      if (frame.type === "user") {
        if (part.type !== "tool_result" || part.is_error || !pending.delete(part.tool_use_id)) throw Error();
      } else if (part.type === "tool_use") {
        if (!["Read","Edit"].includes(part.name) || !files.has(part.input.file_path) ||
            !part.id || ids.has(part.id)) throw Error();
        if (part.name === "Edit") {
          if (edits.has(part.input.file_path)) throw Error();
          edits.add(part.input.file_path);
        }
        ids.add(part.id);
        pending.add(part.id);
      } else if (!["text","thinking","redacted_thinking"].includes(part.type)) throw Error();
    }
  }
  if (pending.size || edits.size !== files.size) throw Error();
  return JSON.stringify(last);
}

// Never include untrusted host output in parse errors.
export function receive(agent: Agent, output: string, file?: string | string[]): NativeReceipt {
  try {
    const paths = typeof file === "string" ? [file] : file;
    const files = new Set(paths);
    if (paths && (!files.size || files.size !== paths.length)) throw Error();
    if (agent === "claude") {
      const result = parseTerminal(file ? claudeEdit(output, files) : output, "native");
      if (!result.result.trim()) throw Error();
      return { session: result.session_id, event: result.uuid, response: result.result };
    }
    const frames = output.trim().split("\n").map(line => JSON.parse(line));
    if (frames[0].type !== "thread.started" || frames[1].type !== "turn.started" ||
        frames.at(-1).type !== "turn.completed") throw Error();
    const session = z.uuid().parse(frames[0].thread_id);
    let receipt: NativeReceipt | undefined;
    const pending = new Map<string,string>();
    const ids = new Set<string>();
    for (const frame of frames.slice(2, -1)) {
      if (receipt) throw Error();
      if (file && frame.item.type === "file_change") {
        const { id, status, changes } = z.object({
          id:z.string().min(1), status:z.string(),
          changes:z.array(z.object({path:z.string(),kind:z.literal("update")})).min(1).max(8),
        }).parse(frame.item);
        const key = JSON.stringify(changes.map(c => c.path).sort());
        if (frame.type === "item.started" && status === "in_progress" && !ids.has(id)) {
          for (const change of changes) if (!files.delete(change.path)) throw Error();
          pending.set(id,key);
          ids.add(id);
        } else if (frame.type === "item.completed" && status === "completed" && pending.get(id) === key) {
          pending.delete(id);
        } else throw Error();
        continue;
      }
      if (frame.type !== "item.completed") throw Error();
      const item = frame.item;
      if (item.type === "reasoning" || (item.type === "agent_message" && item.phase === "commentary")) continue;
      const message = final.parse(item);
      receipt = { session, event: session + ":" + message.id, response: message.text };
    }
    if (!receipt || pending.size || files.size) throw Error();
    return receipt;
  } catch { throw Error("INVALID_NATIVE_RECEIPT"); }
}
