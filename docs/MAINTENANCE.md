# Working on Tak

[Overview](../README.md) · [CLI guide](CLI.md) · [Current work](../TODO.md#resume-here)

## Trunk-based development

`main` is the only permanent source branch. Fetch it before starting each small, independently testable increment. Use one short-lived branch and one pull request against main. Keep unfinished behavior isolated. Preserve atomic commits and include regression tests for fixes.

Review the exact diff adversarially. Record checks and limitations in the PR. Merge the current trunk into the branch if it falls behind. Resolve findings and wait for both required Quality jobs on the updated PR. Use a merge commit without squashing or rebasing. Direct pushes, force pushes and deletion of main are prohibited. If trunk fails, prioritize a corrective or revert PR.

After green push CI, check ancestry, active worktrees and open PRs before deleting merged branches. Keep `gh-pages` separate. Publish only the reviewed `site/` tree there, preserving its history. Merging source never publishes packages, plugins or tags.

## Status

Tak is pre-release. [TODO.md](../TODO.md) is the source of live story status and blockers; [PROGRESS.md](../PROGRESS.md) records observed checks, results and limitations. Do not infer native host capability or release readiness from fixtures or documentation.

The package requires Node.js 22.20 or later. Run `npm ci` and `npm run quality` to typecheck, test, build and verify package contents. GitHub Actions checks the minimum Node.js version and Node.js 24 on pull requests into `main` and pushes to `main`. The `tk` executable is available through the package's `bin` entry after local linking or installation; no global installation is performed by this repository.

The package smoke test requires a Git checkout and `tar`. Stage new source files, migrations and example inputs before running it. The check compares the tar listing with the Git index and declared documents before installing that same archive outside the checkout. Use a clean build. A matching filename cannot establish that its contents are current or safe to publish.

Run `npm run benchmark:ipc` to measure sequential local `hosts.list` socket latency, throughput, event-loop delay, process CPU and RSS. The benchmark uses the actual host-discovery path and does not make live model requests.

## Build local release artifacts

From a trusted Linux checkout with Git, tar, util-linux `script`, Node.js 22.20+ and npm, run `npm ci` first. Use a new output directory. The build reads committed sources from HEAD, checks that the builder matches HEAD and ignores local dist files. Commit any intended changes first.

```sh
out="$(mktemp -d)/release"
npm run build:artifacts -- "$out"
npm run verify:artifacts -- "$out"
```

To give a new developer the complete local trial, install zip and unzip and run `npm run build:kit -- "$PWD/../tak-trial.zip"`. The output must be a new file. Extract it and start with `tak/START_HERE.md`. Return `tak/FEEDBACK.md` privately.

Keep the three tarballs and `release.json` together. The index records SHA-256, revision, exact core and schema, and host version targets. Verify trusted local output only. The verifier installs dependencies with npm in a fresh temporary directory and runs the installed CLI. It needs executable storage under /tmp and may use the network. A checksum alone cannot authenticate a publisher.

The scoped core provides `tk`. Each private adapter imports that same core and exposes `settings()` to print the corresponding hook configuration. These local packages do not install hooks or register plugins. The [plugin plan](SPEC.md#packaging-and-installation) tracks client-specific installation separately. The root `npm pack` command still builds the development archive.

## Rehearse a release

Use a clean, trusted Linux checkout with the [build prerequisites](#build-local-release-artifacts), zip, unzip, sha256sum, Git identity and sandboxed Chrome for [diagram compilation](../scripts/diagrams.sh). Run `git fetch origin main --tags` and fast-forward your clean main checkout to the fetched tip. Inspect the changes since the last released tag, or the full tree for the first release. Verify push CI on that exact SHA. Run `npm run rehearse -- --check-source` to compare against the fetched reference offline, then `npm run rehearse` on that same commit.

The command prints a private temporary directory. It checks out the exact trunk commit and creates a local annotated tag in a clone with no remote, installs locked dependencies, runs quality and diagrams, builds the kit, verifies its checksums and installs the packaged release. Only a successful run prints the candidate digest. Keep it independently with the build log. The local draft previews the GitHub payload. Nothing is uploaded.

1. Review the merge parents, tag, changes, release notes, archive inventory and the [release gate](SPEC.md#rel-04--release-automation). Use the exact kit for live trials under separate approval. Keep evidence private.
2. In the rehearsal clone set `dir=../draft` and `digest` to the recorded digest. For each row of `checks.json` enter the observed status and an evidence reference. Only use `pass` for reviewed results. Run `node scripts/draft.mjs review "$dir" "$digest"`. This validates completeness and candidate identity. A reviewer must verify the referenced evidence. Missing human feedback still blocks release.
3. To retire this local candidate run `node scripts/draft.mjs withdraw "$dir" "$digest"` and confirm review fails. Retain its records. A correction requires a new candidate and fresh evidence. If already public, stop further distribution and seek approval for a channel-specific correction.

Create a public version tag only with owner approval at the qualified SHA. If the candidate changes, repeat qualification. Do not reuse rehearsal receipts for a different commit. Only the reviewed kit and checksum manifest with the matching draft metadata are in scope. Each public action requires [owner authorization](SPEC.md#proposed-release-decisions).

## Reproduce the packaging comparison

To reproduce the [paired packaging measurements](../PROGRESS.md#p1-c--paired-packaging-baseline), install dependencies and run `npm run build` in a source checkout. Recalculate the recorded totals offline with the first command. The last command sends 16 potentially billable requests to Claude Code and Codex. Run it only after explicit approval for the fixed packaging inputs, using a new output file outside the checkout.

```sh
node dist/benchmarks/packaging-report.js < benchmarks/results/p1c.jsonl
# Optional live replay with authorized host executables
TAK_CLAUDE_BIN=aclaude TAK_CODEX_BIN=codex node dist/benchmarks/packaging-run.js --live-16 > ../paired-local.jsonl
```

## Documentation

1. [Problem](PROBLEM.md) · users, problems, goals and success criteria.
2. [Specification](SPEC.md) · 46 baseline checks, the [companion plan](SPEC.md#task-companion) and release criteria.
3. [System design](DESIGN.md) · mission, intent, mandate, context, continuation, verification and recovery.
4. [Software architecture](ARCHITECTURE.md) · component boundaries, contracts, stack and deployment.
5. [LikeC4 models](architecture/) · structure, interactions and deployment.

## Contributing

[Agent guidance](../AGENTS.md) · [Work queue](../TODO.md) · [Build evidence](../PROGRESS.md) · [Code review instructions](../REVIEW.md) · [AI-use policy and records](../AI_USAGE.md)

Start with the first unblocked story in the work queue. Follow ETF and verify each acceptance check before claiming completion.

From the source root, `bash scripts/diagrams.sh` installs pinned CLI tools in a temporary directory and renders the design diagrams. Set PUPPETEER_EXECUTABLE_PATH for a non-default Chrome binary. TAK_DIAGRAM_TOOLS can point to an existing prefix with the exact tool versions.
