<a href="https://y4nn777.github.io/tak/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://y4nn777.github.io/tak/assets/logo-dark.svg">
    <img src="https://y4nn777.github.io/tak/assets/logo.svg" width="175" alt="Tak">
  </picture>
</a>

**Many turns. One mission.**

Tak helps you steer Claude Code and Codex through long coding sessions. It keeps your corrections, decisions and open checks together so you can see what still needs work after an interruption or a context reset.

[Watch a mission unfold](https://y4nn777.github.io/tak/) · [Try Tak locally](#try-tak)

## One mission, two goals

**Make expired tokens unusable without breaking existing clients.** Claude Code says the fix is done. You ask a side question, the conversation gets compacted and you resume in Codex. What should the next prompt say?

| Goal | Evidence from the first attempt |
|---|---|
| Keep the public API stable | The contract test passed. |
| Reject tokens the instant they expire | A token still works when `now == expiresAt`. |

> Fix the equality case. Keep the public API unchanged. Run both checks again on the new code.

The mission is the work you want to finish. Each goal is a result you can verify. One passing test leaves the mission open.

## What you can do today

- Review a draft for missing constraints and decide what to share.
- Set limits on autonomous work and pause it when you need to.
- Recover a failed attempt, review a continuation prompt and inspect the evidence.

The Linux preview works with one active goal at a time. The animation illustrates the [planned workflow](docs/SPEC.md#tc-05a) for tracking multiple goals independently and resuming automatically after compaction.

<a id="linux-installation-and-diagnostics"></a>

## Try Tak

Linux preview · Node.js 22.20 or newer · npm

From a checkout of this repository, create a temporary workspace for Tak's memory and see what needs your attention.

```sh
npm ci
npm run build
export TAK_HOME="$(mktemp -d)"
printf '%s' 'Fix token expiry and keep the public API intact' | node dist/src/main.js mission create
node dist/src/main.js attention
```

Look for `review-goal`. Tak has saved the request and is waiting for you to define success. No agent runs.

<a id="repeat-the-local-expiry-exercise"></a>

[Try the full expiry example](docs/CLI.md#repeat-the-local-expiry-exercise) · [Connect Claude Code or Codex](docs/CLI.md#connect-an-interactive-session) · [Have a Linux kit?](docs/GETTING_STARTED.md)

## Explore

[CLI guide](docs/CLI.md) · [Roadmap](TODO.md#resume-here) · [Contributing](docs/MAINTENANCE.md) · [Report an issue](https://github.com/Y4NN777/tak/issues)

[Apache-2.0](LICENSE) · [Notices](NOTICE)
