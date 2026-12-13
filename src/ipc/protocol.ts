import { z } from "zod";

export const ipcRequestSchema = z
  .object({
    schemaVersion: z.literal(1),
    command: z.literal("hosts.list"),
  })
  .strict();

export type IpcRequest = z.infer<typeof ipcRequestSchema>;

export interface IpcResponse {
  schemaVersion: 1;
  status: "accepted" | "rejected";
  result?: unknown;
  error?: { code: string; message: string };
}
