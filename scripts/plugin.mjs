import { inspect, version } from "./artifacts.mjs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [, , target, out] = process.argv;
if (!["claude","codex","directory"].includes(target) || !out) throw Error("Usage: node scripts/plugin.mjs claude|codex NEW_DIRECTORY or directory NEW_ZIP");
const directory = target === "directory";
const files = new Map();
function write(path, data) {
  const text = typeof data === "string" ? data : JSON.stringify(data, null, 2) + "\n";
  inspect(path, text);
  files.set(path, text);
}
function materialize(base) {
  for (const [path, contents] of files) {
    const file = join(base, path);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, contents);
  }
}
const { version: dev } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
if (![dev,version].every(v => /^[0-9A-Za-z.-]+$/.test(v))) throw Error("Invalid version");
const name = "tak";
const root = directory ? "" : "plugins/tak/";
const manifest = {
  name, version, author: { name: "Y4NN777" }, license: "Apache-2.0",
  description: "Carry a confirmed coding goal across sessions and check evidence. Requires the Tak CLI on Linux.",
};
const portable = { $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", ...manifest };
if (target === "claude") {
  write(".claude-plugin/marketplace.json", {
    name: "tak-local", owner: { name: "Y4NN777" }, plugins: [{ name, source: "./plugins/tak" }],
  });
  write(root + ".claude-plugin/plugin.json", manifest);
} else if (directory) {
  write("plugin.json", {
    ...portable,
    description: "Manual mission handoff, inspection and evidence review. Requires the Tak CLI on Linux. No automatic delivery.",
  });
} else {
  write(".agents/plugins/marketplace.json", {
    name: "tak-local",
    plugins: [{
      name, source: { source: "local", path: "./plugins/tak" },
      category: "Productivity", policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
    }],
  });
  write(root + "plugin.json", { ...portable, extensions: { "com.openai": { hooks: "./hooks/hooks.json" } } });
}
for (const file of ["LICENSE","NOTICE"]) write(root + file, readFileSync(new URL("../"+file, import.meta.url),"utf8"));

const actions = {
  start: ["Start a new Tak mission from a user goal",
    'Check mission list for existing work first. Pipe the exact user request to mission create. Review the returned ID. Draft JSON with result, constraints and criteria (condition and method per criterion). Pipe it to mission propose ID HEAD. Show mission inspect ID before the operator runs mission confirm ID HEAD.'],
  inspect: ["Inspect the current Tak mission and remaining criteria",
    'Use mission list to resolve the ID with the user. Compare mission status ID and mission evidence ID. Distinguish current evidence from historical results and report blockers.'],
  continue: ["Hand off a confirmed Tak mission to this session",
    'Review mission status ID. If paused, ask the operator to review mission resume ID HEAD first. Preview mission restart ID new locally. Ask before sharing the reviewed handoff with this session. Stop on a stale mandate or unresolved conflict.'],
  pause: ["Pause Tak assistance on the selected mission",
    'Read mission inspect ID. Ask the operator to run mission pause ID HEAD and verify with mission status ID. This does not terminate a running host process.'],
  verify: ["Verify a Tak mission against current evidence",
    'Read mission evidence ID. For a trusted Vitest criterion, show the scope and ask the operator to run mission check ID CRITERION_ID. Leave human judgments to the operator. Re-read evidence. Only report completion with a current receipt.'],
  recover: ["Preview selective recovery after a failed Tak attempt",
    'Review mission evidence ID and preview mission recover ID. Compare the checkpoint with current decisions and valid work. Explain what would change before offering mission rebuild ID CHECKPOINT to the operator. Never reset files.'],
};
for (const [action, [description, body]] of Object.entries(actions)) {
  if (directory && !["continue","inspect","verify"].includes(action)) continue;
  write(root + "skills/" + action + "/SKILL.md", `---
name: ${action}
description: ${description}
${target === "claude" ? "disable-model-invocation: true\n" : ""}---

${directory ? "Manual workflow only. No automatic observation, delivery or execution. " : ""}Use only on explicit request in the intended project. Requires Linux, Node.js >=22.20 and a trusted Tak ${version} installation or matching development build.
Prefix every mission command below with \`"$TAK_CLI"\` (operator-provided absolute executable path).
If unavailable, stop and explain the prerequisite. Use mission inspect ID and read mission.head.
Give instructions for a separate terminal outside the chat. Never suggest shell escapes or uploading private output. Show state changes for review. Never enter approval phrases or infer authorization.

${body}
`);
}

if (directory) {
  const staging = mkdtempSync(join(tmpdir(), "tak-directory-"));
  try {
    materialize(staging);
    const archive = execFileSync("zip", ["-X", "-q", "-", ...files.keys()], {
      cwd: staging, env: { PATH: process.env.PATH },
    });
    writeFileSync(out, archive, { flag: "wx" });
  } finally {
    rmSync(staging, { recursive: true });
  }
} else {
  // Never resolve an unrelated tk from the host's PATH.
  const command = `case "$TAK_CLI" in /*) if [ -x "$TAK_CLI" ]; then exec "$TAK_CLI" hook ${target} core=${dev},${version}; fi;; esac`;
  const events = ["SessionStart","UserPromptSubmit","Stop","SessionEnd"];
  write(root + "hooks/hooks.json", {
    hooks: Object.fromEntries(events.map(event => [event, [{
      hooks: [{ type: "command", command, timeout: event === "SessionEnd" ? 3 : 5 }],
    }]])),
  });
  mkdirSync(out); // Never mix a release with stale components.
  materialize(out);
}
