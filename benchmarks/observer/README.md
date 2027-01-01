# Session observer

Measures what coding agents did during a mission by reading their local session logs. Use it to compare native and Tak-assisted runs from outside Tak, and as the reference for the TypeScript port in [TC-13](../../docs/SPEC.md#tc-13) and [TC-14](../../docs/SPEC.md#tc-14). It is not part of the `tk` package.

Python 3.11 or newer, no dependencies. Reads Codex logs, tested with Codex CLI 0.180.0. The log format is not a stable interface. `resources` and recorder liveness need Linux.

```sh
cd benchmarks/observer
cp observer.example.toml observer.toml
python3 -m agent_observer sessions --cwd ~/projects/demo --toml   # paste the blocks into observer.toml
python3 -m agent_observer check
python3 -m agent_observer record --once    # finished mission. Without --once, follow it live
python3 -m agent_observer prompts S01
python3 -m agent_observer report
```

| Command | Result |
|---|---|
| `sessions`, `check` | Find session logs, validate the configuration |
| `record` | Follow prompts, replies, commands, permissions, compactions, tokens, file versions and Git references |
| `prompts` | Each prompt with its steering, replies, questions, failures and outcome |
| `report` | Profile, turns, compactions with the first action, tokens, machine load |
| `trace` | Chronology of one session |
| `alerts` | Recorded alerts, or new ones with `--follow` |
| `resources` | CPU, memory, disk and pressure per session |

Exit codes: 0 done, 1 incomplete, 2 wrong usage or configuration.

## Reading the results

- `line` is the line in the original log. Cite it.
- `steer` marks a prompt that arrived during a turn that already had one.
- `sender` only recognizes a configured prefix. It is a hint, not proof of who wrote the message.
- What follows a prompt is close in time. That does not prove the prompt caused it.
- `inner_error` marks a command that exited with 0 but printed an error. Review it by hand.
- `input` tokens include `cached`.
- `compactions` gives the context size before and after, and whether the agent acted before a new prompt.

## Limits

- Nothing is written outside `data_dir`, and it is refused inside an observed folder. Keep it private and out of Git. Masking catches common secrets, not all of them.
- Hidden reasoning is never recorded.
- With `--once`, machine load, alerts, intermediate file versions and Git movements are missing.

Run the tests with `python3 -m unittest discover -s tests` from this folder.
