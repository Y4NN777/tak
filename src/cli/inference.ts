import { open } from "node:fs/promises";
import { constants } from "node:fs";
import { httpProvider } from "../adapters/http.js";
import type { Contexts } from "../application/contexts.js";

export function configuredProvider(key?: string) {
  const endpoint = process.env.TAK_PROVIDER_URL ?? "";
  const model = process.env.TAK_PROVIDER_MODEL ?? "";
  return { ...httpProvider(endpoint, model, key), endpoint, model };
}

async function credential() {
  const path = process.env.TAK_PROVIDER_KEY_FILE;
  if (!path) return undefined;
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    .catch(() => { throw Error("PRIVATE_KEY_FILE_REQUIRED"); });
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.uid !== process.getuid?.() || stat.mode & 0o077 || stat.size > 8192) {
      throw Error("PRIVATE_KEY_FILE_REQUIRED");
    }
    const key = (await file.readFile("utf8")).trim();
    if (!/^[!-~]{1,8192}$/.test(key)) throw Error("INVALID_KEY_FILE");
    return key;
  } finally {
    await file.close();
  }
}

export async function sendPrepared(contexts: Contexts, id: string, record: string,
  approve: (action: string, details: unknown) => Promise<void>) {
  const { prepared, fingerprint, current, delivery } = contexts.read(id, record);
  const { recipient, endpoint, model } = configuredProvider();
  if (prepared.profile.recipient !== recipient) throw Error("UNAUTHORIZED");
  if (!current) throw Error("STALE_REVISION");
  if (delivery !== "not-sent") throw Error("ALREADY_ATTEMPTED");
  await approve("send", { id, record, endpoint, model, fingerprint,
    format: prepared.format, payload: prepared.payload, missing: prepared.missing });
  const provider = httpProvider(endpoint, model, await credential());
  return contexts.deliver(id, record, fingerprint, recipient, provider.send);
}
