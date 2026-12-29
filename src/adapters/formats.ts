import { isDeepStrictEqual } from "node:util";
import { encode, decode } from "@toon-format/toon";

export const formats = ["json", "markdown", "toon", "native-json"] as const;
export type Format = typeof formats[number];

const title = "## Confirmed mandate\n\n";
function markdown(data: unknown) {
  const body = JSON.stringify(data, null, 2);
  let width = 3;
  for (const match of body.matchAll(/`+/g)) width = Math.max(width, match[0].length + 1);
  const fence = "`".repeat(width);
  return title + fence + "json\n" + body + "\n" + fence;
}

export function verify(data: unknown, format: Format, payload: string) {
  try {
    let restored: unknown;
    switch (format) {
      case "markdown":
        if (payload !== markdown(data)) throw Error();
        restored = JSON.parse(payload.slice(title.length).split("\n").slice(1, -1).join("\n"));
        break;
      case "toon":
        restored = JSON.parse(JSON.stringify(decode(payload, { strict: true })));
        break;
      case "json":
        restored = JSON.parse(payload);
        break;
      case "native-json": {
        const envelope = JSON.parse(payload);
        if (!isDeepStrictEqual(envelope, { schemaVersion: 1, context: data })) throw Error();
        restored = envelope.context;
        break;
      }
      default: throw Error();
    }
    if (!isDeepStrictEqual(data, restored)) throw Error();
  } catch {
    throw Error("INVALID_REPRESENTATION");
  }
}

export function render(data: unknown, format: Format): string {
  try {
    const payload = format === "markdown" ? markdown(data)
      : format === "toon" ? encode(data)
      : format === "native-json" ? JSON.stringify({ schemaVersion: 1, context: data })
      : JSON.stringify(data);
    verify(data, format, payload);
    return payload;
  } catch {
    throw Error("INVALID_REPRESENTATION");
  }
}
