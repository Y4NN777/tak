import type { Format } from "../adapters/formats.js";

export interface Packet {
  fingerprint: string;
  format: Format;
  payload: string;
}

export type Send = (packet: Packet) => Promise<unknown>;
