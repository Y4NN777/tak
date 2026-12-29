# Tak · Your intent. Unbroken.

Keep one goal across coding sessions and check the result yourself. This Linux preview uses a disposable project. You can reach a verified result without a model account or a checkout of Tak.

## Choose your path

| Path | What you need | What it does |
| --- | --- | --- |
| Local CLI | Linux x64 with glibc, Bash, Node 22.20+ and npm, unzip and sha256sum | Run the example below. No agent required. |
| Claude Code | CLI plus Claude Code (tested with 2.1.358 on Node 24.21) | Local marketplace with session hooks and six skills. |
| Codex CLI | CLI plus Codex (tested with 0.180.0 on Node 24.21) | Local marketplace with reviewed hooks and six skills. |
| Codex directory candidate | CLI and a client that supports the portable plugin format | Three manual skills only. No listing or automatic session delivery. |

Start from the extracted candidate kit. Keep its directory intact. The same guide is inside the core archive. If you received only an npm tarball, request the full kit for the plugin examples. Nothing in this guide requires a globally installed Tak.

Use a local disk that permits execution, private permissions, SQLite locking and atomic rename. The machine needs registry access for npm dependencies. Install only from a trusted source. Checksums detect changes, not publisher identity. Never paste private terminal output into a chat or an issue.

## 1. Install in a private trial directory

Use the same Bash terminal. Enter commands individually around interactive prompts. Do not paste the next command while a prompt is open. Stop on any unexpected error. Start in the folder containing this guide and SHA256SUMS. All paths below may contain spaces.

```bash
command -v node npm
node -v
npm -v
sha256sum -c SHA256SUMS
kit="$PWD"
trial=$(mktemp -d)
printf 'Save this private path locally to resume: %s\n' "$trial"
export TAK_HOME="$trial/state"
prefix="$trial/tools"
npm install --prefix "$prefix" --ignore-scripts --no-audit --no-fund "$kit/core/they4nn777-tak-0.2.0-alpha.1.tgz"
export TAK_CLI="$prefix/node_modules/.bin/tk"
"$TAK_CLI" doctor
"$TAK_CLI" init manual
```

Expect storage `ready` and setup `manual`. No need to change PATH if `tk` is missing or already names something else. The other two tarballs are private adapters for integration tests. Do not install them as plugins.

## 2. Confirm one goal

```bash
fixture="$prefix/node_modules/@they4nn777/tak/fixtures/expiry"
mkdir "$trial/project"
cd "$trial/project"
npm install --prefix "$PWD" --ignore-scripts --no-audit --no-fund vitest@5.1.2
cp "$fixture/auth.ts" "$fixture/goal.json" .
for name in boundary contract; do cp "$fixture/$name.test.ts.in" "$name.test.ts"; done
cat goal.json auth.ts contract.test.ts boundary.test.ts
field() { node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))[process.argv[1]]' "$1"; }
id=$(printf '%s' 'Fix token expiry and preserve the public API' | "$TAK_CLI" mission create | field id)
"$TAK_CLI" mission propose "$id" 1 <goal.json
"$TAK_CLI" mission inspect "$id"
```

```bash
"$TAK_CLI" mission confirm "$id" 2
```

Review the exact change at every prompt. Type the requested phrase yourself only if you agree. For this disposable goal, type `confirm`. The assumption about equality is deliberately wrong. The agent may advise only. You will edit the file yourself. The goal becomes active only after confirmation.

## 3. Check the claim

```bash
check_pair() {
  local ids
  ids=$("$TAK_CLI" mission evidence "$id" | node -pe 'JSON.parse(require("fs").readFileSync(0)).criteria.map(c=>c.id).join(" ")') || return 1
  for criterion in $ids; do
    "$TAK_CLI" mission check "$id" "$criterion" || return 1
  done
}
```

```bash
check_pair
```

```bash
"$TAK_CLI" mission evidence "$id"
```

Each `check` authorizes one Vitest run with your local permissions. Only run checks in trusted projects. Expect the contract to pass and the boundary to fail. A failure is evidence. An unavailable check is not. If you see anything else, stop and review the troubleshooting section.

## 4. Preserve the good work

Use the current failure to retire the first assumption. Review the preview and type `invalidate` if it identifies the equality assumption. The changed goal requires fresh evidence. Approve the two checks again. Previewing recovery does not restore files.

```bash
failed=$("$TAK_CLI" mission evidence "$id" | node -pe 'JSON.parse(require("fs").readFileSync(0)).criteria.find(c=>c.status==="failed").evidence.at(-1)')
```

```bash
"$TAK_CLI" mission invalidate "$id" 0 "$failed"
```

```bash
check_pair
```

```bash
"$TAK_CLI" mission recover "$id"
```

This is a good point to try the optional handoff below. To finish locally, continue here. Change just the comparison in the disposable project, then approve two fresh checks.

```bash
sed -i 's/expiry >= now/expiry > now/' auth.ts
```

```bash
check_pair
```

```bash
"$TAK_CLI" mission evidence "$id"
```

Expect both criteria to be satisfied and the next action to be `complete`. Only then record completion.

```bash
fingerprint=$("$TAK_CLI" mission evidence "$id" | field fingerprint)
"$TAK_CLI" mission complete "$id" "$fingerprint"
"$TAK_CLI" mission status "$id"
```

Success means the last command shows `state` as `verified`, two verified criteria and a completion receipt. The separate `hostStop` field can remain `unverified` because no host cancellation was requested. A new process reopens the store on every command. Changes to the goal or files can invalidate that receipt.

## 5. Optional agent handoff

Use an active mission, for example the one at step 4 before the manual edit. The local walkthrough needs no agent. Starting a client may contact its provider, consume quota and save history. Use a dedicated test profile with no previous Tak installation. Keep the kit in place until you remove the marketplaces. Review the commands in each plugin's hooks/hooks.json. They run the absolute TAK_CLI you exported. Do not add project hooks on top of a plugin.

### Claude Code

In the original shell with Claude Code on PATH, use the local marketplace only.

```bash
claude plugin validate "$kit/claude/plugins/tak"
claude plugin marketplace add "$kit/claude"
claude plugin install tak@tak-local
```

Restart Claude Code inside the trial project. To inspect a mission manually, select `/tak:inspect`. Skills give instructions. They do not grant approvals.

### Codex CLI

In the original shell with Codex on PATH, install the other local marketplace.

```bash
codex plugin marketplace add "$kit/codex"
codex plugin add tak@tak-local
```

Restart Codex inside the trial project. Open `/hooks`. Review the four commands. Decline if any command or project is unexpected. Until approved, stay manual. The separate `tak-directory.zip` is a submission candidate without hooks, not an active listing. For a manual skills-only trial, use a fresh profile, extract that ZIP into an empty `plugins/tak` in a copy of the Codex marketplace in place of the local plugin, then install the copy instead. Use `$tak:inspect`, `$tak:continue` and `$tak:verify`. No automatic delivery is available there.

### Move from Claude Code to Codex

For a manual handoff, run the following two commands in the original shell. Review the goal, constraints and remaining checks. No model call is needed for the manual handoff. For the offline trial, inspect the new-session preview locally and return to step 4. If you choose to use a client, share only the part you approve. Ask for advice on equality without tools or edits. The operator applies the change and returns to step 4. Never rely on a host's claim of success.

```bash
"$TAK_CLI" mission status "$id"
"$TAK_CLI" mission restart "$id" new
```

For automatic delivery, launch each interactive client in turn from a shell with the same TAK_HOME, TAK_CLI and project directory. Run `printf 'export TAK_HOME=%q TAK_CLI=%q; cd %q\n' "$TAK_HOME" "$TAK_CLI" "$PWD"` in the original Bash shell and run its output in a second Bash terminal on the same machine. Start the client there. Trust only the trial folder. If prompted to trust a parent directory, stop. If the initial event preceded hook review, send one harmless message after approval.

In the original shell, run `"$TAK_CLI" mission sessions`. Match the current client and session, then run `"$TAK_CLI" mission attach "$id" claude SESSION_ID`, replacing SESSION_ID with the exact ID. Review the payload and type `attach` only if correct. Ask for the goal, then inspect `"$TAK_CLI" mission observations "$id"`. Detach with `"$TAK_CLI" mission detach "$id" claude SESSION_ID` while the session is still open. Repeat with `codex` and its new ID. Never guess an ID. A session restart or changed mission head requires fresh attachment.

## Privacy and removal

The trial's local SQLite database holds goals, decisions, approvals, evidence, context records and session metadata. Hooks receive event input including prompts. Tak discards prompt and reply text on this path. Attachment shares the reviewed goal, decisions and current status with the selected host. Host history, logs, exports and backups are separate. Avoid secrets. Explicit HTTP delivery requires separate configuration and approval. npm downloads dependencies. Running project tests executes local code.

Only remove what you installed. Close the sessions first. For Claude use `claude plugin uninstall tak@tak-local` then `claude plugin marketplace remove tak-local`. For Codex use `codex plugin remove tak@tak-local` then `codex plugin marketplace remove tak-local`. Neither operation erases the shared store. Keep the CLI until you finish reviewing your records.

For an individual source, inspect its ID and mission head and review `"$TAK_CLI" mission forget "$id" HEAD SOURCE_ID`. This removes the authorized local source content and dependent material. It cannot recall copies already shared. To uninstall this trial CLI run `npm uninstall --prefix "${prefix:?}" @they4nn777/tak`. Print `printf '%s\n' "$trial"` before closing the shell. Keep the private trial directory for later inspection or remove that specific directory yourself when you no longer want any of its contents.

## Troubleshooting and support

- **NOT_APPROVED** — A blank or incorrect answer does not authorize the action. Inspect mission evidence. If you intended to run both checks, enter `check_pair` again and approve each prompt individually.
- **No interactive approval** — Use a real terminal for confirmation and checks. Run one command at a time. Do not pipe confirmation phrases.
- **Storage unavailable** — Check Node, private directory ownership, free space and native module support. Avoid synchronized folders and filesystems that forbid executable mappings. Do not delete a failing store.
- **Check unavailable** — Verify the working directory, test filenames, installed Vitest and scope. Inspect the latest evidence reason. Never replace an automated failure with a human pass.
- **Stale decision or receipt** — Reopen status and evidence. Review the latest head and rerun affected checks. Never replay an unknown external action.
- **No session** — Check the plugin, executable path, shared environment and host trust. Reinstall matching versions if incompatible. Use the manual handoff if discovery fails.
- **Lost shell** — Set `trial` to the saved trial directory and repeat the TAK_HOME, prefix and TAK_CLI assignments from step 1. Reopen the same project and run `"$TAK_CLI" mission list`. Recover the ID locally. Do not start a duplicate mission.

Report reproducible problems to [Tak support](https://github.com/Y4NN777/tak/issues). Include OS, Node, client version, step and sanitized error. Never upload your database, raw prompt, IDs, keys or full terminal log. For this trial, return the short FEEDBACK.md form privately to the person who gave you the kit.
