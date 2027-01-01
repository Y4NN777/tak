# Tak

[Apache-2.0](LICENSE) · [Project notices](NOTICE) · [Support](https://github.com/Y4NN777/tak/issues)

**Your intent. Unbroken.**

Tak is a task companion for engineers working with agents. Ask a side question halfway through a long run, come back tomorrow or switch agents. You should be able to see which requests are still open, what changed and what actually passed.

**Available in the Linux preview.** You can [follow a conversation locally](#conversation-memory) before creating a mission and [track several requests](#requests-across-sessions) through a change of agent. [Record an interruption](#interruptions-and-request-paths) and [review pending decisions](#attention-and-control). With Claude Code and Codex you can confirm a mission, deliver relevant context on supported turns, inspect evidence and recover selectively. Automatic delivery depends on the client and your approval.

[Review your prompts and realign the next turn](#prompt-intelligence-and-realignment) after steering or compaction. Local reminders work offline. Asking the attached client for an isolated suggestion requires separate approval. The [companion plan](docs/SPEC.md#task-companion) covers the resident service and terminal dashboard.

[Resume development](TODO.md#resume-here) · [Try a local mission](#try-a-local-mission) · [Verify a result](#verify-a-mission) · [Connect an agent](#connect-an-interactive-session)

## Linux installation and diagnostics

Received a Linux candidate kit? Start with [the standalone guide](docs/GETTING_STARTED.md) and its private trial directory.

Use Node.js 22.20 or newer and npm. In a clean source checkout run `npm ci`, `npm run build` and `npm pack`. Keep the resulting archive outside the project you are testing. From the archive directory, use a fresh prefix to avoid replacing another program named tk.

```sh
command -v tk || true
prefix=$(mktemp -d)
npm install --prefix "$prefix" --no-audit --no-fund "$PWD/tak-0.1.0.tgz"
tk="$prefix/node_modules/.bin/tk"
export TAK_HOME="$(mktemp -d)"
"$tk" doctor
```

Keep the absolute CLI and state paths for subsequent shells. Use a persistent private directory for real work. Doctor opens the local database and applies migrations. A storage failure returns a nonzero exit code. The host check runs only version and help commands. An advertised capability still needs a separate authorized trial. The manual path works without Claude Code.

### Guided first use

In a trusted project root, run the installed executable by absolute path, especially when another command already uses the name `tk`. Use the same private state directory in the host and CLI. If needed, set `TAK_CLAUDE_BIN` or `TAK_CODEX_BIN` to an executable path.

```sh
"$tk" init
"$tk" init claude
"$tk" init claude --apply
```

Substitute `codex` for Claude Code. The first command initializes private storage, checks the Node version and SQLite access, checks PATH for collisions and previews both project configurations. Discovery checks executable files without running the hosts. The selected preview shows the target, existing Tak events and additions. Only `--apply` can change host files. Review the commands and type `install` at the terminal to approve. A different answer leaves the settings untouched. Repeat setup skips current entries.

Tak adds missing event groups and preserves unrelated settings. It reformats JSON and uses private permissions when replacing a file. Close other settings editors first. Links, malformed or lossy JSON, conflicting Tak commands and files above 256 KiB require manual review. If you move the installation, review and remove stale Tak entries before reinstalling. Keep local absolute paths out of Git.

For manual operation run `"$tk" init manual`. Use the mission commands to manage intent locally and `"$tk" mission restart ID new` to review a confirmed handoff. No host connection is required. Hook installation, host trust and mission attachment are separate decisions.

### Build local release artifacts

From a trusted Linux checkout with Git, tar, util-linux `script`, Node.js 22.20+ and npm, run `npm ci` first. Use a new output directory. The build reads committed sources from HEAD, checks that the builder matches HEAD and ignores local dist files. Commit any intended changes first.

```sh
out="$(mktemp -d)/release"
npm run build:artifacts -- "$out"
npm run verify:artifacts -- "$out"
```

To give a new developer the complete local trial, install zip and unzip and run `npm run build:kit -- "$PWD/../tak-trial.zip"`. The output must be a new file. Extract it and start with `tak/START_HERE.md`. Return `tak/FEEDBACK.md` privately.

Keep the three tarballs and `release.json` together. The index records SHA-256, revision, exact core and schema, and host version targets. Verify trusted local output only. The verifier installs dependencies with npm in a fresh temporary directory and runs the installed CLI. It needs executable storage under /tmp and may use the network. A checksum alone cannot authenticate a publisher.

The scoped core provides `tk`. Each private adapter imports that same core and exposes `settings()` to print the corresponding hook configuration. These local packages do not install hooks or register plugins. The [plugin plan](docs/SPEC.md#packaging-and-installation) tracks client-specific installation separately. The root `npm pack` command still builds the development archive.

### Rehearse a release

Use a clean, trusted Linux checkout with the [build prerequisites](#build-local-release-artifacts), zip, unzip, sha256sum, Git identity and sandboxed Chrome for [diagram compilation](scripts/diagrams.sh). Fetch main, develop and tags. Inspect both sides of `git log --left-right origin/main...origin/develop` and the file changes. Resolve any main-only work through a reviewed branch first. Run `npm run rehearse` on the proposed head.

The command prints a private temporary directory. It simulates a separate promotion merge and annotated tag in a clone with no remote, installs locked dependencies, runs quality and diagrams, builds the kit, verifies its checksums and installs the packaged release. Only a successful run prints the candidate digest. Keep it independently with the build log. The local draft previews the GitHub payload. Nothing is uploaded.

1. Review the merge parents, tag, changes, release notes, archive inventory and the [release gate](docs/SPEC.md#rel-04--release-automation). Use the exact kit for live trials under separate approval. Keep evidence private.
2. In the rehearsal clone set `dir=../draft` and `digest` to the recorded digest. For each row of `checks.json` enter the observed status and an evidence reference. Only use `pass` for reviewed results. Run `node scripts/draft.mjs review "$dir" "$digest"`. This validates completeness and candidate identity. A reviewer must verify the referenced evidence. Missing human feedback still blocks release.
3. To retire this local candidate run `node scripts/draft.mjs withdraw "$dir" "$digest"` and confirm review fails. Retain its records. A correction requires a new candidate and fresh evidence. If already public, stop further distribution and seek approval for a channel-specific correction.

A real promotion needs a separate authorized PR into main. Repeat qualification at its actual merge SHA. Do not reuse rehearsal receipts for a different commit. Only the reviewed kit and checksum manifest with the matching draft metadata are in scope. Each public action requires [owner authorization](docs/SPEC.md#proposed-release-decisions).

### Repeat the local expiry exercise

Use the installed fixture in a disposable directory. The example deliberately starts with an incorrect assumption and a failing boundary check. Only confirm this test mandate inside the exercise.

```sh
fixture="$prefix/node_modules/tak/fixtures/expiry"
trial=$(mktemp -d)
cd "$trial"
npm install --prefix "$trial" --no-audit --no-fund vitest@5.1.2
cp "$fixture/auth.ts" "$fixture/goal.json" .
for name in boundary contract; do cp "$fixture/$name.test.ts.in" "$name.test.ts"; done
id=$(printf 'Fix authentication and preserve the public API' | "$tk" mission create | node -p 'JSON.parse(require("fs").readFileSync(0)).id')
"$tk" mission propose "$id" 1 <goal.json
"$tk" mission confirm "$id" 2
"$tk" mission evidence "$id"
```

Use the criterion IDs with `mission check`. The contract passes and equality fails. Inspect the failed evidence ID, then use `mission invalidate ID 0 EVIDENCE_ID` and rerun both checks on the revised mandate. Inspect `mission recover ID`. Change the comparison from `>=` to `>` in the disposable file, check both criteria again and pass the current evidence fingerprint to `mission complete`. Reopen `mission status` in the same project. Model calls are unnecessary for this local exercise.

From the source root, `bash scripts/diagrams.sh` installs pinned CLI tools in a temporary directory and renders the design diagrams. Set PUPPETEER_EXECUTABLE_PATH for a non-default Chrome binary. TAK_DIAGRAM_TOOLS can point to an existing prefix with the exact tool versions.

## Compatibility

Tested on Pop!_OS 24.04 LTS, Linux x64, glibc 2.39, npm 11.19.0. The scoped core and adapters are local candidates. Client checks use the CLI surfaces only.

| Surface | Node.js | Verified scope |
| --- | --- | --- |
| Installed CLI and both adapters | 22.20.0 and 24.21.0 | Clean profile, paths with spaces, manual mission, guided setup with stand-ins, denial, approval and repeat setup. Prebuilt better-sqlite3 13.2.0 loaded SQLite 3.54.1. |
| Claude Code 2.1.358 | 24.21.0 | Local marketplace installation, interactive delivery through the versioned hook, prompt and stop receipts, removal. |
| Codex CLI 0.180.0 | 24.21.0 | Local marketplace installation, interactive delivery through the versioned hook, prompt and stop receipts, removal. The directory candidate is manual only. |
| Shared store | 24.21.0 | Schema 7 to 8 on installed clients. Schema 9 to 12 and 12 to 13 on local builds with rollback, retry, retained evidence, unresolved effects and scoped deletion. |
| Optional MCP bridge | N/A | Not used by these channels. Untested. |

The [interactive trials](PROGRESS.md#2026-12-29--pkg-07-client-requalification) used synthetic missions in real clients. A hook receipt alone cannot prove task completion. Native client operation on Node 22, desktop apps, public listings, macOS, Windows, ARM and musl remain unqualified.

Use a local filesystem with private Unix permissions, reliable SQLite locking and atomic rename. Native modules require executable mappings. File replacement also needs hard links on one filesystem. Network shares and synchronized stores are untested. The [artifact check](#build-local-release-artifacts) uses a fresh npm profile and downloads dependencies with install scripts disabled. It needs registry access. Building artifacts needs developer tools. The installed commands run with just Node and Tak on PATH.

## Bootstrap commands

```bash
tk hosts
tk host probe claude
tk host probe claude --live
tk ipc serve --socket /path/to/private-directory/tak.sock
```

`tk hosts` lists manual, test-only fake, Claude Code and Codex reports. The live probe makes two model requests, disables Claude tools, uses a temporary empty working directory, and may incur provider charges and create Claude Code session history. Run it only when explicitly authorized. IPC accepts read-only `hosts.list` requests and requires a user-owned private parent directory.
Set `TAK_CLAUDE_BIN` to a trusted executable path or command name to select a Claude Code wrapper. The live probe prefers `--safe-mode` for signed-in users and falls back to `--bare` on older clients advertising it. The second turn must recall the first token in the same session. Both turns must return successful terminal results with a valid session UUID and distinct event UUIDs.

Send one newline-terminated JSON request per connection. Keep the client open until the server ends the response. Closing the client early cancels pending discovery.

## Try a local mission

Use the same working directory across sessions. Tak uses its real path as the project identity and the local OS account as the operator. The private database defaults to `~/.local/share/tak/tak.sqlite`. Set `TAK_HOME` to a private directory to isolate a trial. Worktrees with different paths are distinct projects.

After installing the archive in a dedicated project, run the following commands from the project you want to manage. Replace the ID with the one returned by create. Each mutation returns a new `head`. Use that number for the next change. If a write is stale, inspect the current state and review the change again.

```sh
printf '%s' 'Fix authentication without breaking the API' | tk mission create
id='<returned mission UUID>'
printf '%s' '{"result":"Fix authentication","constraints":["Keep the API"],"criteria":[{"condition":"Regression passes","method":"vitest tests/api.test.ts"}]}' |
  tk mission propose "$id" 1
tk mission inspect "$id"
tk mission confirm "$id" 2
tk mission status "$id"
tk mission link "$id" 3 review-session
```

Replace the example test path with an existing Vitest file in the project. Run `tk mission context ID 8192` to preview the confirmed local mandate. The byte limit applies to the UTF-8 `payload` string, excluding diagnostics and the canonical copy. Confirmation dates can be omitted to fit. If the obligations, exceptions and pending criteria cannot fit, the command fails with `INSUFFICIENT_CONTEXT`. This preview neither records delivery nor sends data.

Use `mission list` to find local IDs. Propose again to edit or replace a goal, retaining IDs for existing criteria. Only a reviewed confirmation activates the revision. While a draft awaits review, Tak withholds new instructions and treats prior packets as stale. The operator types the requested phrase in a terminal after reviewing the exact change. No human approval commands are exposed to the host socket. This relies on a trusted terminal and OS account. It cannot isolate hostile processes running as that user.

- Use `mission pause|resume|disable|enable|cancel ID HEAD` to control assistance. Cancel ends local assistance. See [Continue a stopped turn](#continue-a-stopped-turn) for dispatch and interruption limits.
- Pipe a JSON source such as `{"origin":"correction","content":"Preserve the public API in this project"}` to `mission capture ID HEAD`. Use `mission discover ID HEAD SOURCE_ID` for a local suggestion. Review the source, candidate and conflicts with `mission inspect ID [subject]`. The local interpreter recognizes a limited set of API phrases and otherwise preserves text for editing. Treat suggestions as untrusted.
- Pipe a complete rule such as `{"key":"api.signature","value":"preserve","scope":"mission"}` to `mission edit ID HEAD DECISION_ID`. A named exception can set `subject` and `supersedes` to a function name and an existing decision ID respectively. Review and authorize with `mission decide ID HEAD DECISION_ID`, or reject a candidate or revoke a decision with `mission revoke ID HEAD DECISION_ID` in its originating mission. Project and profile scopes require explicit confirmation.
- Mark sensitive sources with `"restricted":true` at capture. Only a placeholder is retained. Keep secrets out of ordinary requests, rules, labels and goals. Transmission requires explicit terminal approval. `mission forget ID HEAD SOURCE_ID` removes the source content, dependent decisions and affected local context payloads. Independently entered text, copies in backups and external host histories are outside this operation.

To allow a host to inspect one mission, start `tk ipc serve --socket PATH --mission ID` and review the interactive grant. The private file `PATH.grant` holds a temporary credential. Supply it only to the intended local client. A newline-terminated request with schemaVersion 1, command `mission.inspect`, mission ID in `mission` and credential in `token` returns only state, enabled and head. The grant expires with the server. Normal shutdown removes the file. Without this option only `hosts.list` is available.

## Verify a mission

Choose a verification method and relevant files when proposing a criterion. For example, use these entries in the goal's `criteria` array.

```json
[
  {"condition":"Public API regression passes","method":"vitest tests/api.test.ts","evidenceScope":"files:src,tests,package.json,package-lock.json"},
  {"condition":"The guide is clear to a new contributor","method":"human","evidenceScope":"files:README.md"}
]
```

The first method runs the project's installed Vitest on one named file. The second requires an operator judgment. Other method labels, including free-form shell commands, stay unknown. Review and confirm a revised goal to change a method.

```sh
tk mission evidence "$id"
tk mission check "$id" '<automated criterion UUID>'
tk mission judge "$id" '<human criterion UUID>' pass
tk mission status "$id"
tk mission evidence "$id"
tk mission complete "$id" '<latest assessment fingerprint>'
```

Each check requires approval in a trusted terminal. Review the exact project, criterion and scope. Only authorize trusted projects. Vitest executes project code, configuration and dependencies with your local permissions. The runner has a 90-second deadline. Tak accepts a complete successful report for the requested file, records assertion failures separately and treats missing dependencies, skipped tests and inconclusive reports as unavailable. Use `judge` with `pass` or `fail` only for a human method. A progress note or agent message cannot satisfy a criterion.

- Include every relevant input, configuration and lockfile in the comma-separated project-relative scope. Tak always includes the named test. The default scope covers the workspace except `.git` and `node_modules`. Keep `TAK_HOME` outside the scope. Missing paths, symlinks, nonregular files or a scan above 4,096 entries or 32 MiB make the identity unavailable. The snapshot covers file contents, paths and modes, including uncommitted edits. It cannot attest external services or prevent concurrent file changes.
- `evidence` lists historical results and each criterion's current evidence IDs. A failed criterion calls for correction. An unknown one calls for a check, a method or human judgment. Incompatible current results remain contested until resolved by a reviewed revision or changed inputs and fresh evidence. A new unavailable run withdraws a prior pass. After an interrupted check the operator can start a fresh check after 95 seconds.
- When every criterion is satisfied, use the latest fingerprint to record completion. New completion receipts and recovery plans cite passing evidence. Inconclusive attempts remain inspectable in the evidence history. Tak rechecks the current assessment inside the mission transaction. A later relevant edit moves the receipt out of current status while preserving history. `mission context` separates pending actions from criteria to preserve. Verification alone grants no dispatch authority.

## Claude Code plugin

Build from this checkout. Install the CLI above first, then export its absolute path and keep the same private TAK_HOME in both terminals. Use a disposable profile for trials. Do not combine plugin delivery with project hooks for the same agent.

```sh
export TAK_CLI="$tk"
market=$(mktemp -d)/claude
node scripts/plugin.mjs claude "$market"
claude plugin validate "$market/plugins/tak"
claude plugin marketplace add "$market"
claude plugin install tak@tak-local
```

Inspect the generated commands before installation. Restart Claude Code in your project and follow [steps 2–4](#connect-an-interactive-session) using the installed CLI. Hooks require the exported executable path. They receive session events including prompt input. Tak discards the text. Use `/tak:start`, `/tak:inspect`, `/tak:continue`, `/tak:pause`, `/tak:verify` or `/tak:recover` for guidance. Keep approvals in your terminal. Run `claude plugin disable tak@tak-local` and restart to stop discovery. For removal use `claude plugin uninstall tak@tak-local` then `claude plugin marketplace remove tak-local`.

## Codex plugin

**Local marketplace.** Use the Linux CLI installed above, the same private TAK_HOME and a fresh Codex profile for testing. Keep the generated directory while the marketplace is configured. Check existing marketplaces and avoid duplicate hooks. These commands register the plugin in the active profile.

```sh
export TAK_CLI="$tk"
market=$(mktemp -d)/codex
node scripts/plugin.mjs codex "$market"
codex plugin marketplace add "$market"
codex plugin add tak@tak-local
```

Start Codex in your project. Open `/hooks` and inspect the four commands before trusting them. Each runs the absolute executable you provided. Follow steps 2–4 under [Connect an interactive session](#connect-an-interactive-session). Without approval, use the manual workflow below. Remove with `codex plugin remove tak@tak-local` then `codex plugin marketplace remove tak-local`.

**Directory candidate.** With Info-ZIP installed, run `node scripts/plugin.mjs directory tak.zip` and inspect with `unzip -Z1 tak.zip`. The [directory rules](https://developers.openai.com/plugins/deploy/submission) exclude lifecycle hooks. This separate archive provides three skills and no automatic observation or delivery. It has not been submitted.

**Manual workflow for either package.** Select `$tak:inspect` and review status in your own terminal. Use `$tak:continue` with the part of `"$TAK_CLI" mission restart ID new` you approve for sharing. Use `$tak:verify` to review missing checks against `"$TAK_CLI" mission evidence ID`. Only the operator can authorize a check or make a human judgment.

## Upgrade or remove Tak

1. Stop all writers and close attached sessions. Keep your old installation. With the store closed, make a private copy of the entire TAK_HOME directory, including any SQLite sidecars. Use a separate, empty prefix for the new CLI and keep the same project path.
2. Run the new CLI's `doctor` against a disposable copy of the store first. Opening a store can migrate it. Compare `mission list`, `mission inspect ID`, `mission attempts ID` and `mission evidence ID` with the original. Resolve unknown effects before continuing. Repeat on the original only after the trial succeeds.
3. If migration fails, stop. The pending SQL batch rolls back. Verify the old store with the old binary before resuming. Never edit the migration ledger or point an older binary at a successfully upgraded store. To restore a backup, keep the failed directory separately and review any later changes first.
4. Rebuild the matching plugins and replace the old installations using their individual instructions above. Set TAK_CLI to the new absolute path, restart and review hooks again. An incompatible plugin command may fail before session discovery. Use manual mode until the pair matches. Reattach explicitly.

Removing one plugin leaves the other client, the CLI and shared missions in place. If you installed project hooks separately, remove only the matching Tak commands from that project. Keep unrelated entries. Remove the CLI only after all consumers have stopped using it.

For explicit source deletion, follow the [local mission controls](#try-a-local-mission). Uninstalling never requests that action.

## Connect an interactive session

Use a trusted project and a private `TAK_HOME` outside it. Run the host and Tak as the same user, from the same project root, with the same state directory. Review the generated commands. They run with your local permissions and refer to the current Node and installed Tak paths. Regenerate them if either moves.

1. Complete [guided first use](#guided-first-use) or configure hooks manually. For manual configuration run `tk hooks claude` or `tk hooks codex`. This prints a JSON fragment. Merge the four entries by event into [Claude Code project settings](https://code.claude.com/docs/en/hooks) in `.claude/settings.local.json` or [Codex project hooks](https://developers.openai.com/codex/hooks/) in `.codex/hooks.json`. Keep existing entries and avoid duplicates. Keep machine-specific paths out of Git. Claude Code can also load the fragment with `--settings` for one invocation.
2. Start or resume the interactive CLI. Review the project and trust only the commands you inspected. In Codex use `/hooks`. In another terminal run `tk mission sessions`. If the start event preceded hook approval, send a harmless message first. By default Tak registers only routing metadata before attachment. Conversation memory needs its own approval.
3. Match the session ID with the host. Do not guess when multiple sessions are listed. Run `tk mission attach "$id" codex "$session"` (or substitute `claude`). Review the exact recipient and mandate. Type `attach` to authorize delivery. Keep using the host normally.
4. Inspect `tk mission observations "$id"` and `tk mission evidence "$id"`. Run `tk mission detach "$id" codex "$session"` to stop sharing. Remove the four hook entries to stop discovery altogether.

The first prompt receives the confirmed goal, applicable rules and criterion status. After a matched stop Tak sends the shorter of the current status list and a change list keyed by criterion ID. Keep the last confirmed mandate and apply changes by ID. A reference adds no permissions. Missing stops and reported compaction trigger a full refresh. Overlapping prompts without turn IDs require full refreshes until a fresh session. Tak stores routing and causal metadata and context digests. By default it discards prompt and reply text. It always ignores transcript paths. A hook receipt records a local event, never model acceptance or task completion.

A binding lasts up to eight hours from discovery. A normal session end removes it. A new start or resume requires reattachment, as do mandate or mission head changes. Use attach again to refresh a stale binding. Pause or cancellation suppresses sharing. Previously delivered context may remain in host history. Tak cannot stop the user's own messages or change tool permissions.

Hooks return no context on invalid input, an unavailable store or an inactive mandate. Up to 64 sessions per project, 256 KiB per incoming event and 6,000 UTF-8 bytes per context. Use `mission restart ID new` for a manual handoff if hooks are unavailable. Without a host turn ID, stop correlation assumes sequential turns. No parallel dispatch, background transcript reader or automatic tool execution is enabled by attachment.

## Conversation memory

Start with `tk memory list` from your project. No mission is required. With the [interactive hooks](#connect-an-interactive-session) installed, match the host and session, then copy the **generation** ID. A new start can change this ID. If discovery needs a first message, use a harmless one. Tak cannot backfill it.

```sh
tk memory list
key='<generation from sessions>'
tk memory start "$key" B 30
tk memory show "$key"
tk memory search "$key"
```

Review the project, agent, session, effective fields and minutes in a trusted terminal. Type `remember` only if you want to store future observations. Search prompts for a literal, case-insensitive query. Show prints local JSON containing permitted text. Protect redirected output. Neither operation sends data to a model.

| Choice | Available local content |
|---|---|
| A, default | No conversation archive. Mission receipts and explicit mission inputs keep their own lifecycle. |
| B | Submitted prompts and derived reply signals such as a question or a mention of a problem. These are deterministic hints, with no verbatim replies or proof of success. |
| C | Submitted prompts and available final replies. The current hooks do not supply tool actions or results. |
| D | Name fields after minutes, for example `tk memory start "$key" D 15 prompt summary`. Choose from `prompt reply summary action result`. A reply takes precedence over a summary. Automatic replies require an observed prompt. |

To work offline, use `tk memory start manual B 30` and use the returned generation as `key`. Enter a submitted message with `tk memory add "$key" prompt`. Use `reply`, `action` or `result` for other permitted material. Manual entries carry a source label and cannot attach a host or authorize execution.

**Control and deletion.** `tk memory forget "$key" ENTRY_ID` removes one entry and any paired hook response to a forgotten prompt. Routing markers remain for deduplication. `tk memory revoke "$key"` stops collection and deletes the archive. These commands require confirmation. To apply a project-wide denial, use `tk memory restrict reply`. This also denies derived summaries. Changing restrictions, including resetting them with `tk memory restrict`, erases **all conversation grants and archives in this project** after confirmation. It leaves missions intact. Detaching a mission alone does not revoke separate collection consent.

**Coverage.** Check individual entries for missing or filtered fields. A missing stop produces no reply record. Overlapping prompts without turn IDs make the pairing uncertain. Host coverage excludes manual entries. No drafts, hidden reasoning or transcript files are read. Keep secrets out of monitored sessions. Filters drop common credential patterns, explicitly restricted fields and entries over 8 KiB. They cannot recognize every secret. Storage uses the private local SQLite database in plaintext. Backups, exports and host history are independent copies.

Collection ends with the session or upon reaching 128 entries, including gap markers. Use `list` to find a closed archive. Retention is 1 to 480 minutes capped by the original session deadline. Expired data becomes inaccessible and is purged on the next local store access. Back up before upgrading to schema 13. Older binaries reject the new store.

## Requests across sessions

A single prompt can contain several requests. In `tk memory show "$key"` find a retained **prompt** entry. Use its entry ID, not the host turn ID. Run `tk request track "$entry"` for one request or `tk request track "$entry" --split` for several. At the terminal, enter the exact consecutive parts as a JSON array, for example `["Plan a prototype.", "Review each screen.", "Which license?"]`. Only whitespace may be skipped. Review the split before typing `track`. Tak returns request IDs in order.

```sh
tk request list
tk request offer "$first" "$reply"
tk request link "$first" "$prototype"
tk request link "$second" "$review"
tk request show "$first"
```

The optional offer points to an available reply entry in the same conversation. Use `unoffer` to remove it. A B-mode signal cannot substitute for a reply. Linking requires an existing confirmed mission ID. Inspect the submitted excerpt, offer, commitment, next action and remaining criteria separately. Leave the license question unassigned. Repeating `link` with the correct mission or using `unlink` appends a correction. A changed mandate needs a new review. Only a current completion receipt closes a linked request.

After restarting Tak or switching agents, reopen `tk request list` in the same project and profile. To deliver the prototype goal alone, [attach that mission](#connect-an-interactive-session) to the chosen session. Request links never attach an agent. Detach an existing binding before selecting another mission. New hooks do not retrieve other requests, replies or handoff records.

For another project under the same local profile, create and confirm a distinct mission there. From the source project run `tk request handoff "$first" /absolute/destination "$destination_mission"`. Review the exact excerpt and destination. In the destination run `tk request incoming`. The reference conveys no authority and does not copy the surrounding prompt. To retract it use `tk request withdraw "$first"` in the source. Each request can have one current handoff. Relinking withdraws it. A change of destination restrictions or either confirmed goal invalidates access.

Tracking is explicit. Requests and their link history live only as long as the underlying local prompt. Forgetting the prompt, revoking its collection or reaching its deadline removes these references, including incoming ones. Independently confirmed missions and previously delivered material retain their own lifecycle.

## Interruptions and request paths

Use `tk request show "$id"` to find the current `path`, observed gaps, related requests and remaining criteria. The initial path is the request ID. Review each change in the terminal. A path records the history of a request. It does not control a Git branch or a running agent.

For example, track the prototype and the license question as separate requests. Use the following sequence if the question interrupts work and you later resume manually.

```sh
tk request mark "$prototype" "$path" side "$license"
tk request mark "$prototype" "$path" interrupt
tk request mark "$license" "$license_path" answer
tk request show "$prototype"
tk request mark "$prototype" "$path" resume manual
```

| Action after the path | Effect |
|---|---|
| `side OTHER` or `steer OTHER` | Reference another tracked request as a side question or correction. The confirmed mandate stays unchanged. |
| `queue` | Record work to pick up later. |
| `interrupt` or `compact` | Keep the request open until the point of resumption is confirmed. |
| `resume GENERATION` or `resume manual` | Confirm where work actually continued. Use a current session attached to the linked mandate or confirm a manual continuation. This sends nothing. |
| `answer` | Close an unlinked question. Mission-linked work still requires evidence. |
| `replace OTHER` or `cancel` | Explicitly supersede or withdraw this request. These actions do not stop the host. |
| `fork PARENT_PATH` | Record a retry or regeneration under the current path or an ancestor. Use the returned path for further changes. |

To record two alternatives, fork from the root, then issue `fork ROOT` on the new path. The second child becomes current. The previous sibling cannot accept further steering. Each new path starts interrupted, without the prior offer, handoff or active mission link. Link a distinct confirmed mission before using mission evidence on the new branch. Earlier links and events remain inspectable within source retention.

An attached session can report compaction or leave a prompt without a matching stop. A subsequent submission, detachment or session end can expose that gap. A stop alone never confirms resumption. Silence alone cannot identify a lost event. If an operation has unknown effects, inspect it and use [mission reconciliation](#continue-a-stopped-turn) before proceeding. Pause active automation before changing the work it controls. Request annotations never replay an action, stop a process or grant permission.

## Prompt intelligence and realignment

Suppose you asked for a form and a keyboard review, then added a focus-ring requirement during implementation. After a context reset you want the next turn to keep all three obligations.

1. Use [conversation memory](#conversation-memory) and [track the original request](#requests-across-sessions). Link it to a confirmed mission. Track the correction in the same generation. Mark it with `tk request mark "$request" "$path" steer "$correction"`. This records guidance for the plan. Revise the mandate separately if the requirements changed.
2. Run `tk prompt history "$generation"` to inspect earlier open requests, retained events, replies, steering and mission evidence. Replies use reviewed offers or matching native turn IDs. Follow the request IDs in `patterns` to compare repeated exact corrections with different corrections and their outcomes. Missing observations stay unknown. Actions are linked by mission revision, so the sequence cannot establish why an agent changed course.
3. Run `tk prompt draft "$mission"` and enter a non-sensitive draft locally. Tak points to the first unmuted constraint absent verbatim. Repeat with `accept`, `edit`, `decline` or `mute` after the mission ID. Review the exact output. Only mute persists, scoped to that constraint and revision. No draft is sent or installed as a rule.
4. After steering or compaction, run `tk prompt prepare "$request"`. Review the current goal, rules, request path, latest steering and evidence. Other threads, assumptions and older steering are excluded. Copy the prompt manually or use `tk prompt edit "$request"` for a reviewed manual addition. Neither action changes the host session.

For background delivery, [attach the matching session](#connect-an-interactive-session), then run `tk prompt queue "$request"`. Confirm once. At the next supported prompt hook Tak reconstructs and checks the reviewed window before supplying additional context. It never substitutes the submitted message. A different turn, changed evidence, steering, compaction or lost authority can invalidate the snapshot. Review again if stale. Use `tk prompt withdraw "$request"` to cancel pending delivery while keeping ordinary session attachment.

Check `tk prompt status "$request"` in the same session. Prepared means a local preview is available. Queued means authorized for one boundary. Delivered means the hook committed its output, with no guarantee the client applied it. Acknowledged means a matching stop was observed. Only mark `resume` with the generation after verifying actual resumption. These session receipts expire and do not establish task completion.

### Optional isolated suggestion

`tk prompt infer "$request"` separately previews one tool-free request to the attached Claude Code or Codex client. It may use quota and create provider history. It runs in a fresh directory with a separate conversation and a restricted environment. It is independent of continuation grants. Treat its output as an untrusted suggestion for manual review. It cannot queue itself. The reviewed queue uses the deterministic window.

Tak limits hook windows to 6,000 UTF-8 bytes, manual windows to 16,384 bytes and accepted suggestions to 4,096 bytes. One isolated call waits up to 45 seconds or remaining consent, whichever is shorter. These limits do not cap provider billing. With no supported route, refusal or an unavailable provider, use the permitted local preview. Tak never substitutes a provider. Renew expired consent and supply missing context explicitly. No ChatGPT connector is qualified.

## Attention and control

Run `tk attention` on return to a project. Decisions come first, followed by delegated work and information. Use `mission status` and `request show` on the listed IDs. Three requests blocked by the same failed check share one decision. After compaction each affected request still needs its own resumption. An unresolved operation comes first even on a paused mission. Inspect its effects before reconciliation.

| View | What you get |
| --- | --- |
| `tk attention observer` | Facts and safety stops on demand, without prompting or starting work. |
| `tk attention companion` | The default view adds next-step help. |
| `tk attention coach` | Optional hints tied to failed or conflicting checks. Confirm `tk attention dismiss ADVICE_ID` to hide that hint locally for the current evidence. |
| `tk attention supervised` | Escalate decisions for operator review while keeping independent work visible. Use `tk mission assisted ID HEAD` to revoke automatic continuation. |

Views never change grants. Closing the terminal grants nothing. [Automatic continuation](#continue-a-stopped-turn) needs separate, finite approval. Pause a mission with `tk mission pause ID HEAD`. A stop request alone cannot prove cancellation.

### Voluntary attention timing

For one local operator, record only explicitly measured active intervals in Unix milliseconds. Exclude idle waiting. Include approvals, recovery and effort on failed or abandoned missions. Use `complete` only for full coverage and `partial` for known gaps. Each write requires terminal review. There is no automatic timer.

```sh
tk attention record "$id" tak "$start_ms" "$end_ms" complete
tk attention timing tak "$id" "$other_id"
tk attention erase tak
```

Use `native` for unaided work and `demo` for synthetic trials. Supply the entire fixed cohort on each report. Time is counted once across overlaps and ambiguous attribution is flagged. Missing, partial or obsolete coverage, synthetic trials and zero currently verified missions yield a null time per verified mission. Samples stay in the local project until erased by cohort. Timing does not measure model usage or establish a productivity gain.

## Start a native turn

Run `tk mission native "$id" claude` or `tk mission native "$id" codex review` for an active mission with a correction or evidence gap. Use `mission assisted` first if a prior automatic grant exists. Choose a trusted executable with `TAK_CLAUDE_BIN` or `TAK_CODEX_BIN` (defaults are `claude` and `codex` on PATH). Inspect the recipient and outgoing context before typing `native`. Host accounts, fees and local policies apply. Use a trusted temporary directory outside the project.

Tak starts one fresh CLI session in a disposable directory with editing disabled. Optional `review` authorizes a second fresh session with the same agent and includes the first reply as untrusted input. Each call has a 90-second deadline. Tak records terminal events directly in `mission observations` and `mission attempts`. Replies go to stdout. Only their digests go into Tak storage. A lost receipt blocks dispatch pending operator reconciliation. The operation UUID serves as the session placeholder until receipt. A pause requests local process termination. Remote cancellation is not guaranteed.

This path observes only sessions launched by that command. For an existing session use the handoff below. Use `mission restart "$id" new` for a manual handoff.

## Authorize one correction

Use a disposable, trusted Linux project. **Vitest runs the generated code, project configuration and dependencies with your local permissions.** The temporary agent directory does not isolate the subsequent tests. Use an isolated development environment without secrets. Only approve if you accept this execution and the outgoing source. Keep other writers out of the project during the run.

To try the [expiry exercise](#repeat-the-local-expiry-exercise), start fresh and replace the goal before `mission propose`. Reuse the two existing criteria and remove the contradictory assumption and tool prohibition.

```sh
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  const { criteria } = JSON.parse(readFileSync("goal.json","utf8"));
  writeFileSync("goal.json", JSON.stringify({ result:"Reject expiry at equality",
    constraints:["Keep the public API and change only the comparison"],
    editableFile:"auth.ts", criteria }));
'
```

Propose and confirm this goal, then run `mission check` on the boundary criterion. With a current failure, choose **one** agent.

```sh
"$tk" mission work "$id" claude auth.ts
# Alternatively use "$tk" mission work "$id" codex auth.ts
"$tk" mission attempts "$id"
"$tk" mission evidence "$id"
```

Review the exact source, executable, intent and check list before typing `work`. For this single-file form, name one existing root TypeScript file (simple basename, up to 24 KiB UTF-8). Each of up to eight Vitest criteria must explicitly include that file in its `files:` scope. Include all other relevant inputs as well.

Tak copies only that source to a fresh directory. Claude Code gets Read and Edit. Codex gets a workspace write sandbox with shell, web search and multi-agent support disabled. Tak accepts one matching update, checks the working file and scoped inputs again, replaces the source and runs each approved check. A failed check leaves the edit available for inspection. Only a current completion receipt establishes success. Review `mission status` even when the command exits normally. An interruption may leave the edit installed. Inspect the file and reconcile unknown effects before continuing. No automatic retry runs.

### Correct several files together

For a coordinated change use `editableFiles` instead of `editableFile`. For example, in a trusted project with the following sources and tests, propose and confirm this goal.

```json
{
  "result": "Include the start and exclude the end of the interval",
  "constraints": ["Keep the public API and change only the comparisons"],
  "editableFiles": ["src/start.ts", "src/end.ts"],
  "criteria": [
    {"condition":"Both boundaries are correct","method":"vitest range.test.ts","evidenceScope":"files:src/start.ts,src/end.ts"},
    {"condition":"Interior values still pass","method":"vitest preserve.test.ts","evidenceScope":"files:src/start.ts,src/end.ts"}
  ]
}
```

Run the checks to establish the failure. Then pass the exact paths in the same order as the confirmed list.

```sh
tk mission work "$id" codex src/start.ts src/end.ts
tk mission attempts "$id"
tk mission evidence "$id"
tk mission status "$id"
```

- Name two to eight distinct existing TypeScript files. Simple names and project-relative subdirectories are supported. No links, test directories, dotfiles, creation, deletion or renaming. The 24 KiB limit applies to each source. The full request, including escaped source and context, must fit 65,536 bytes.
- Each check must cover at least one target and the checks together must cover all of them. A named directory covers its descendants. Other scoped inputs, including sibling files, stay local and are checked for drift. Include relevant configuration and dependency inputs in your scopes.
- One approval covers one native turn and all listed checks. Claude Code uses one Edit per source. Codex may group updates. Tak requires every requested file to change and rejects unexpected files. A failed or inconclusive check leaves the installed changes for review. A successful model reply alone cannot close the mission.

### Run a bounded repair

Keep `work` for a single turn. To let Tak choose successive targets, confirm either editable form above. Run `mission check` for **every** criterion. Resolve unknown or conflicting results first. Use a separate criterion per defect with the narrowest accurate scope. For example, `files:src/start.ts` selects just the start boundary. A scope covering both files requires a change to both.

```sh
tk mission repair "$id" codex 4 2  # or claude
tk mission status "$id"
tk mission attempts "$id"
tk mission evidence "$id"
```

Review the executable, goal, sources, target mapping, checks and limits before typing `repair`. The first number authorizes 1–8 turns including the first. The second is the consecutive repetition threshold, from 1 through the first number. Use a trusted, exclusive workspace. Each round can spend host quota and run **all** approved tests, including generated code, with local permissions.

Tak sends the first failing criterion's target sources, the mission context, the failure category, up to 32 failed test positions and the previous round's changed paths and digests. It checks for a repeated workspace state and counts consecutive failures of the same target with the same reason and failing test positions. Positions assume stable test order. A passing check that fails stops the run for inspection. Changes stay on disk.

Inspect `status.repair` for the latest run's `used`, `max`, `repeat`, `reason` and the mission's cumulative repair `total`. Unknown dispatches count. Only a current completion receipt proves success. Use `tk mission pause "$id" HEAD` from a second terminal with the current head to request a stop. An in-flight local check may finish. After interruption, inspect attempts and follow the recovery steps below. A recorded `continue` describes the last round's decision. Reopening never starts another turn. Recheck missing evidence and approve a fresh run to extend the budget.

### Inspect an interrupted replacement

Use an exclusive workspace on one filesystem supporting hard links. File replacements and SQLite cannot commit as one atomic operation. Tak stages all files first. On a detected installation error it tries to restore originals where its replacement is still intact. A crash or competing writer can leave a partial change or a private `.tak-edit-<operation>` directory. Do not commit that directory.

Check `mission attempts` for the operation ID and ordered `editInputs`. Compare the working files with the original hashes (SHA-256 of the JSON-encoded source string). In the recovery directory, `old0.ts` corresponds to the first original and `new0.ts` to a staged replacement, if present. Inspect conflicts before manually restoring anything. Reconcile an unknown attempt only after inspecting its effects. Rerun the checks on the resulting tree. Tak never retries an uncertain edit automatically.

## Continue a stopped turn

The reference integration resumes one existing Claude Code print session for tool-free advice. It never launches a competing agent loop. Use a trusted local terminal and executable. Each real turn may incur charges and create host history. Leave `TAK_CLAUDE_BIN` unset for a manual handoff. A missing or unsupported executable also leaves submission to the operator.

Link the session with `mission link`. Wrap the authorized Claude Code JSON result in an observation as described under [Check a public contract](#check-a-public-contract). The stop needs the original intent revision, a linked session, an event UUID, a successful result and no newer result from that session. An example input shape for `stop.json` is shown below. Replace the entire inner object with the actual result.

```json
{"schemaVersion":1,"kind":"claude-result","intentRevision":1,"result":{"type":"result","is_error":false,"uuid":"<event UUID>","session_id":"<session UUID>","result":"<actual response>"}}
```

```sh
tk mission observe "$id" < stop.json
stop='<returned observation UUID>'
tk mission next "$id" "$stop"
tk mission next "$id" "$stop" steps
```

Choose one path for this stop. In assisted mode, review the exact recipient, current mandate and instruction before typing `continue`. Edits are limited to concise advice (`brief`) or numbered steps (`steps`). The prompt includes confirmed context, current progress and criteria. Check these before approving external transmission.

```sh
export TAK_CLAUDE_BIN=/path/to/trusted/claude
tk mission continue "$id" "$stop" steps
```

For bounded automatic mode, approve an additional turn allowance and a repetition limit, each from 1 to 100. Optionally append a window of 1 to 86400 seconds. Its absolute deadline starts at preview and survives restart. Expiry prevents further sends under that grant and bounds the wait for a receipt. Inspect unresolved effects before retrying. The example grants two turns within five minutes and stops after two equivalent attempts. Feed the approved event to `react`. It can submit one continuation per eligible event without another prompt. There is no background listener.

```sh
tk mission automatic "$id" "$stop" 2 2 300
tk mission react "$id" < stop.json
tk mission status "$id"
tk mission attempts "$id"
```

For the next event, map the finished receipt's `event`, `session` and `response` to `uuid`, `session_id` and `result` using the originating intent revision. Only the approved stop and matching successors can consume that grant. Update relevant evidence before requesting further work. Take care with stdout as it contains the response. The local attempt history stores identifiers and digests without copying the prompt or response text.

- The ceiling counts Tak's automatic dispatches, including uncertain attempts. Confirmed host cancellation retires the grant. Inspected failures count towards the repetition limit, which also applies to manual fallback. A fresh explicit grant is needed to extend it. Tak applies a 90-second transport deadline. It cannot enforce provider cost or total host work limits.
- Inspect `continuation.reason` and `hostStop` in status. A repeated unresolved action on the same criterion, inputs and failure category calls for investigation. A changed mandate requires fresh review. `tk mission assisted ID HEAD` removes the automatic grant and requests a stop for an outstanding attempt.
- Pause, disable and cancel prevent new sends and revoke the grant. The Claude Code adapter cannot confirm immediate interruption. A lost turn receipt stays unknown and blocks context delivery, new checks, dispatch and completion pending reconciliation. Never infer success from the host stopping.

## Check a public contract

Use a linked session and the originating `mission.active.revision` from `tk mission inspect ID`. This differs from the write head. For example, pipe the following source to `tk mission capture ID HEAD`, run `discover` and inspect the candidate before using `decide`. The examples are optional user evidence. Only explicit confirmation activates the rule.

```json
{"origin":"correction","content":"Preserve the public API","evidence":{"example":"Keep parse(string)","counterexample":"Replace it with parse(number)"}}
```

The reference check uses confirmed `api.signature` obligations with value `preserve` and respects named exceptions. Supply complete before and after TypeScript snapshots for one file. Replace the revision and session with your own.

```sh
tk mission observe "$id" <<'JSON'
{"schemaVersion":1,"sessionId":"review-session","intentRevision":2,"kind":"artifact","path":"api.ts","revision":"r2","eventId":"diff-2","causeId":"edit-2","before":"export function parse(s:string):number{return +s}","after":"export function parse(s:number):number{return s}"}
JSON
tk mission observations "$id"
tk mission align "$id" '<observation UUID returned by observe>'
```

A supplied snapshot can show a changed signature even when the action is missing. A matching action report can arrive later through the same command with `{"schemaVersion":1,"sessionId":"review-session","intentRevision":2,"kind":"action","subject":"parse","eventId":"edit-2"}`. Rerun `align` to inspect coverage. An action alone supports suspicion only. Corrections are suggestions. Tak never intercepts or reverts an edit here.

- The comparison covers explicitly typed named exported functions. Re-exports, inferred types and other unsupported exports can yield `partial-api`. This is a syntactic comparison. It cannot prove semantic compatibility or follow changes in referenced types.
- Optional fields include `contextId`, `attemptId`, `observedAt` and one-based `sequence` per producer and session. Supply the original context ID when available. Otherwise Tak records the rules applicable at import. A later rule change can make that comparison historical. Event IDs must be unique per producer within a mission. Without one, each import remains separate.
- For a permitted Claude Code JSON result use `kind` of `claude-result`, schema version, intent revision and the original envelope under `result`. Tak uses its session ID and optional UUID. This operator import provides no live action feed or authenticated host attestation.
- Keep secrets out of imports. The CLI accepts up to 64 KiB of input. Tak stores metadata, changed names and a digest locally. It discards the supplied file bodies and model text. Keep the original artifacts available for inspection.

## Prepare and review an instruction

To report work, pipe a source such as `{"origin":"progress","content":"{\"revision\":\"r4\",\"summary\":\"Tests pending\"}"}` to `tk mission capture ID HEAD`. The latest report is an unverified observation. A restricted latest report leaves a gap. Only the evidence assessment can satisfy a criterion.

```sh
printf '%s' '{"recipient":"local-operator","support":"configured","formats":["json","markdown","toon"],"tokenizer":"o200k_base","maxTokens":4096}' |
  tk mission prepare "$id" 8192
tk mission record "$id" '<returned context UUID>'
```

Preparation stores the canonical JSON, exact rendered instruction, provenance, omissions and counts locally. The byte budget covers the instruction up to 1 MiB. Optional confirmation history is removed first. Token limits require the named tokenizer and exclude transport overhead. Declare only formats the recipient accepts. Support is operator-supplied (`configured` or `verified`). JSON is preferred without measurements. TOON requires uniform rows and a measured saving over JSON. Markdown contains fenced JSON. The optional `native-json` contract wraps the data as `{"schemaVersion":1,"context":...}`.

For an explicit HTTP handoff, set `TAK_PROVIDER_URL` to an HTTPS endpoint (HTTP only for loopback IPs) and `TAK_PROVIDER_MODEL` to the model name. Optionally set `TAK_PROVIDER_KEY_FILE` to a private, operator-owned file containing the bearer token. Keep credentials out of URLs and profiles. Prepare again with recipient `http`. Review the exact destination and payload in a trusted terminal with `tk mission send ID CONTEXT_UUID`. Type `send` only to authorize that transfer. Changes to the mandate or destination require fresh preparation.

The endpoint receives a JSON POST with `model`, `format`, string `input` and an `x-tak-context` header. It must echo that header as `x-tak-receipt` and return only `{"proposal":"..."}` within 30 seconds and 64 KiB. A receipt records transport delivery. Every proposal remains untrusted, and invalid proposals are rejected even after acknowledgment. Check `mission record` after failures. Reconcile unknown effects with the provider before considering another transfer. Tak never retries a reserved record automatically.

## Status

Tak is pre-release. [TODO.md](TODO.md) is the source of live story status and blockers; [PROGRESS.md](PROGRESS.md) records observed checks, results and limitations. Do not infer native host capability or release readiness from fixtures or documentation.

The package requires Node.js 22.20 or later. Run `npm ci` and `npm run quality` to typecheck, test, build and verify package contents. GitHub Actions checks the minimum Node.js version and Node.js 24 for pull requests to `develop` and `main`, and for pushes to `develop`. The `tk` executable is available through the package's `bin` entry after local linking or installation; no global installation is performed by this repository.

The package smoke test requires a Git checkout and `tar`. Stage new source files, migrations and example inputs before running it. The check compares the tar listing with the Git index and declared documents before installing that same archive outside the checkout. Use a clean build. A matching filename cannot establish that its contents are current or safe to publish.

Run `npm run benchmark:ipc` to measure sequential local `hosts.list` socket latency, throughput, event-loop delay, process CPU and RSS. The benchmark uses the actual host-discovery path and does not make live model requests.

### Reproduce the packaging comparison

To reproduce the [paired packaging measurements](PROGRESS.md#p1-c--paired-packaging-baseline), install dependencies and run `npm run build` in a source checkout. Recalculate the recorded totals offline with the first command. The last command sends 16 potentially billable requests to Claude Code and Codex. Run it only after explicit approval for the fixed packaging inputs, using a new output file outside the checkout.

```sh
node dist/benchmarks/packaging-report.js < benchmarks/results/p1c.jsonl
# Optional live replay with authorized host executables
TAK_CLAUDE_BIN=aclaude TAK_CODEX_BIN=codex node dist/benchmarks/packaging-run.js --live-16 > ../paired-local.jsonl
```

## Documentation

1. [Problem](docs/PROBLEM.md) · users, problems, goals and success criteria.
2. [Specification](docs/SPEC.md) · 46 baseline checks, the [companion plan](docs/SPEC.md#task-companion) and release criteria.
3. [System design](docs/DESIGN.md) · mission, intent, mandate, context, continuation, verification and recovery.
4. [Software architecture](docs/ARCHITECTURE.md) · component boundaries, contracts, stack and deployment.
5. [LikeC4 models](docs/architecture/) · structure, interactions and deployment.

## Working on Tak

[Agent guidance](AGENTS.md) · [Work queue](TODO.md) · [Build evidence](PROGRESS.md) · [Code review instructions](REVIEW.md) · [AI-use policy and records](AI_USAGE.md)

Start with the first unblocked story in the work queue. Follow ETF and verify each acceptance check before claiming completion.

## Engineering principles

Preserve the intent. Sustain the progress. Recover from failure. Prove the outcome.

### Interrupted turns

Run `tk mission restart ID new` for a local handoff. Only copy the context field after reviewing the recipient. With TAK_CLAUDE_BIN set, `restart ID native` also checks advertised resume support for the latest linked session. Use the existing continue command on an eligible stop to actually resume. A session reference does not guarantee accessible history. Neither preview dispatches.

For an unknown attempt, inspect the host or external system first. Leave it unresolved if the outcome is uncertain. After verifying a terminal outcome, run `tk mission reconcile ID OPERATION SESSION finished|failed|cancelled INSPECTION_REF` and confirm the displayed binding. Use a non-sensitive record identifier. Tak trusts the local operator's inspection and cannot independently authenticate that external record. This retires automatic authority, preserves spent turns and never retries the operation. A finished turn is not proof of goal completion.

### Selective recovery

Inspect `tk mission checkpoints ID` and `tk mission evidence ID`. Checkpoint identifiers refer to local records. A turn has a prompt digest when available, an observation may reference a prepared context, and neither gives you an external transcript.

If a current failing Vitest check disproves an assumption, use `tk mission invalidate ID ZERO_BASED_INDEX EVIDENCE_ID`. Review the exact change. Approval creates a new mandate version, retires matching assumptions and detaches the prior progress note. Identical normalized claims in later notes are filtered. Review paraphrases yourself.

Preview `tk mission recover ID [CHECKPOINT]`. The selected point anchors the evidence references. The instruction uses the current mandate and files. To record the reviewed lineage, use `tk mission rebuild ID CHECKPOINT`. Confirmation stores references and a digest, clears automatic authorization and returns local context for review. No file restore, budget reset, tool replay or host send occurs.
