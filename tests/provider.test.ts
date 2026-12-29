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

it("sends exactly the approved context, withholding restricted observations and rejecting invalid replies", async () => {
  const { openLocal } = await import("../src/cli/local.js");
  const { sendPrepared, configuredProvider } = await import("../src/cli/inference.js");
  const { vi } = await import("vitest");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const dir = mkdtempSync(tmpdir() + "/tak-http-");
  const local = openLocal(dir, "project");
  const requests: string[] = [];
  try {
    const m = local.missions;
    const goal = m.propose(m.prepare("private original"), {
      result: "Fix parsing", constraints: ["Preserve signatures"],
      criteria: [{ condition: "API stable", method: "compare" }],
    });
    const ref = m.confirm(goal, goal.digest!);
    local.knowledge.capture(ref, { origin: "progress", restricted: true,
      content: JSON.stringify({ revision: "internal", summary: "withheld-marker" }) });
    await serve((req, res) => {
      let body = "";
      req.on("data", chunk => body += chunk);
      req.on("end", () => {
        requests.push(JSON.parse(body).input);
        res.setHeader("x-tak-receipt", String(req.headers["x-tak-context"]));
        res.end(requests.length === 1 ? '{"proposal":"Review"}' : '{"proposal":"Go","authorized":true}');
      });
    }, async url => {
      vi.stubEnv("TAK_PROVIDER_URL", url);
      vi.stubEnv("TAK_PROVIDER_MODEL", "demo");
      vi.stubEnv("TAK_PROVIDER_KEY_FILE", undefined);
      const dispatch = async () => {
        const record = await local.contexts.save(ref.id, { recipient: configuredProvider().recipient,
          formats: ["json"], support: "configured" }, 8192);
        const result = sendPrepared(local.contexts, ref.id, record.id, async (action, details) => {
          expect(action).toBe("send");
          expect(details).toMatchObject({ payload: record.prepared.payload });
        });
        try { return await result; }
        finally {
          expect(requests.at(-1)).toBe(record.prepared.payload);
          expect(local.contexts.read(ref.id, record.id).delivery).toBe("delivered");
        }
      };
      expect(await dispatch()).toEqual({ delivery: "delivered", candidate: "Review", authorized: false });
      await expect(dispatch()).rejects.toThrow("INVALID_PROPOSAL");
      expect(requests).toHaveLength(2);
      expect(requests.join("")).not.toMatch(/withheld-marker|private original/);
    });
  } finally {
    vi.unstubAllEnvs();
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
