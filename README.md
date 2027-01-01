<a href="https://y4nn777.github.io/tak/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://y4nn777.github.io/tak/assets/logo-dark.svg">
    <img src="https://y4nn777.github.io/tak/assets/logo.svg" width="175" alt="Tak">
  </picture>
</a>

**Many turns. One mission.**

Tak helps you define what counts as done, steer Claude Code and Codex as you work, and check the result against your original request. [Try the interactive demo](https://y4nn777.github.io/tak/).

Imagine you ask Claude Code to **fix token expiry and keep the public API intact**. Halfway through, you ask a side question. Tomorrow you open Codex.

Tak shows you which checks passed and which failed. The API is intact, but a token still works at the exact moment it expires. You know where to pick up.

## Pick up the thread

- **Before a turn**, check your draft for a constraint you may have left out.
- **During a run**, set limits on what the agent can do on its own.
- **After an interruption**, review open requests and bring the relevant context into the next turn.
- **When the agent says “done”**, inspect the checks behind each result.

You choose what Tak remembers locally. You can review a proposed prompt, change it or discard it. Asking an agent for a separate suggestion or sending context requires your approval.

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
