import { createHash } from "node:crypto";
import type { Send } from "../ports/provider.js";

export function httpProvider(endpoint: string, model: string, key?: string, timeoutMs = 30_000, parent?: AbortSignal) {
  const url = URL.parse(endpoint);
  if (!url || url.username || url.password || url.search || url.hash ||
      !(url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(url.hostname)))) {
    throw Error("INVALID_ENDPOINT");
  }
  if (!/^[a-zA-Z0-9._:/-]{1,160}$/.test(model)) throw Error("INVALID_MODEL");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 90_000) throw Error("INVALID_TIMEOUT");
  const recipient = "http." + createHash("sha256").update(JSON.stringify([url.href, model])).digest("hex");
  const send: Send = async ({ payload, format, fingerprint }) => {
    const deadline = AbortSignal.timeout(timeoutMs);
    const signal = parent ? AbortSignal.any([parent, deadline]) : deadline;
    const headers: Record<string, string> = { "content-type": "application/json", "x-tak-context": fingerprint };
    if (key) headers.authorization = "Bearer " + key;
    let failure = "PROVIDER_FAILED";
    try {
      const response = await fetch(url, {
        method: "POST", signal, redirect: "error", headers,
        body: JSON.stringify({ model, format, input: payload }),
      });
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw Error();
      }
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.byteLength;
        if (size > 65536) {
          failure = "OUTPUT_LIMIT";
          throw Error();
        }
        chunks.push(chunk);
      }
      // Only the transport header can attest receipt, never generated text.
      const receipt = response.headers.get("x-tak-receipt");
      let data: unknown;
      try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
      catch { return { receipt }; }
      if (!data || typeof data !== "object" || Object.keys(data).length !== 1 || !("proposal" in data)) {
        return { receipt };
      }
      return { receipt, proposal: data.proposal };
    } catch {
      throw Error(parent?.aborted ? "CANCELLED" : deadline.aborted ? "TIMEOUT" : failure);
    }
  };
  return { recipient, send };
}
