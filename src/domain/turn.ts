export interface Attempt {
  operation: string;
  cause: string;
  session: string;
  revision: number;
  mandate: string;
  target: string;
  signature: string;
  approval: string;
  recipient: string;
  reserved: string;
  status: "unknown" | "finished" | "cancelled" | "not-sent";
  ended?: string;
  event?: string;
  responseDigest?: string;
}
