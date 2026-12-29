import { createServer, type RequestListener } from "node:http";
import { expect, it } from "vitest";
import { httpProvider } from "../src/adapters/http.js";

async function serve(handler: RequestListener, check: (url: string) => Promise<void>) {
  const server = createServer(handler);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw Error();
    await check("http://127.0.0.1:" + address.port + "/suggest");
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

const packet = { fingerprint: "context-1", format: "json" as const, payload: "{}" };
it("sends the selected payload once, keeping the key out of prompt and receipt", async () => {
  let body = "", auth = "";
  await serve((req, res) => {
    auth = req.headers.authorization ?? "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      res.setHeader("x-tak-receipt", String(req.headers["x-tak-context"]));
      res.end(JSON.stringify({ proposal: "Verify" }));
    });
  }, async url => {
    const p = httpProvider(url, "fixture", "synthetic");
    expect(p.recipient).not.toBe(httpProvider(url, "other").recipient);
    expect(await p.send(packet)).toEqual({ receipt: packet.fingerprint, proposal: "Verify" });
    expect(auth).toBe("Bearer synthetic");
    expect(JSON.parse(body)).toEqual({ model: "fixture", format: "json", input: "{}" });
  });
});

it("rejects unsafe configuration, timeout, redirects and oversized provider output", async () => {
  for (const url of ["http://example.org", "https://user@example.org", "https://example.org/?key=abc"]) {
    expect(() => httpProvider(url, "test")).toThrow("INVALID_ENDPOINT");
  }
  await serve(() => {}, async url => {
    await expect(httpProvider(url, "fixture", undefined, 50).send(packet)).rejects.toThrow("TIMEOUT");
  });
  await serve((_, res) => { res.writeHead(307, { location: "/other" }); res.end(); }, async url => {
    await expect(httpProvider(url, "fixture").send(packet)).rejects.toThrow("PROVIDER_FAILED");
  });
  await serve((_, res) => res.end("a".repeat(65537)), async url => {
    await expect(httpProvider(url, "fixture").send(packet)).rejects.toThrow("OUTPUT_LIMIT");
  });
});
