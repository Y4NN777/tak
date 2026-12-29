import { z } from "zod";

const hosts = z
  .object({
    schemaVersion: z.literal(1),
    command: z.literal("hosts.list"),
  })
  .strict();

export const ipcRequestSchema = z.discriminatedUnion("command", [
  hosts,
  z.strictObject({
    schemaVersion: z.literal(1), command: z.literal("mission.inspect"),
    mission: z.uuid(), token: z.string().regex(/^[0-9a-f]{64}$/),
  }),
]);

export type IpcRequest = z.infer<typeof ipcRequestSchema>;

export interface IpcResponse {
  schemaVersion: 1;
  status: "accepted" | "rejected";
  result?: unknown;
  error?: { code: string; message: string };
}
