"""Command line. Exit codes: 0 done, 1 incomplete, 2 wrong usage or configuration."""
import argparse
import json
import sys
import time
from pathlib import Path

from . import SCHEMA_VERSION, __version__, codex, report
from .config import ConfigError, expand, load, utc
from .record import Recorder, problems
from .resources import Sampler
from .store import Busy, Store, now


def _parser():
    parser = argparse.ArgumentParser(prog="agent-observer", description="Read-only observation of coding-agent sessions.")
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(dest="command", required=True)

    find = commands.add_parser("sessions", help="list session logs, to fill the configuration")
    find.add_argument("--home", default="~/.codex")
    find.add_argument("--cwd", help="keep sessions opened in this folder or below")
    find.add_argument("--since", help="keep sessions started from this date (UTC)")
    find.add_argument("--toml", action="store_true", help="print [[sessions]] blocks")

    def add(name, text, window=True):
        command = commands.add_parser(name, help=text)
        command.add_argument("-c", "--config", default="observer.toml")
        if window:
            command.add_argument("--since", help="UTC date")
            command.add_argument("--until", help="UTC date")
        return command

    add("check", "check the configuration and the session logs", False)
    record = add("record", "record activity, alerts, file versions and git references", False)
    record.add_argument("--once", action="store_true", help="read what exists, then stop")
    sampler = add("resources", "sample CPU, memory, disk and pressure", False)
    sampler.add_argument("--observer-pid", type=int, help="process whose cost is the observation itself")
    sampler.add_argument("--samples", type=int, help="stop after this number of samples")
    alerts = add("alerts", "print alerts", True)
    alerts.add_argument("--follow", action="store_true", help="wait for new alerts only")
    add("report", "profile, turns, tokens and resources, as JSON")
    prompts = add("prompts", "each prompt with its corrections, replies and outcome, as JSON")
    prompts.add_argument("session", nargs="?")
    trace = add("trace", "chronology of one session")
    trace.add_argument("session")
    return parser


def _sessions(args):
    root = expand(args.cwd, Path.cwd()) if args.cwd else None
    since, found = utc(args.since) if args.since else "", 0
    for log in codex.discover(expand(args.home, Path.cwd())):
        if log.validator or log.started < since or (root and not Path(log.cwd).is_relative_to(root)):
            continue
        found += 1
        if args.toml:
            print(f'[[sessions]]\nname = "S{found:02}"\nthread_id = "{log.thread_id}"\nrepo = {json.dumps(log.cwd)}\n')
        else:
            print(f"{log.started}  {log.thread_id}  {log.cwd}")
    if not found:
        print("no session found", file=sys.stderr)
    return 0 if found else 1


def _check(config):
    logs = {log.thread_id for log in codex.discover(config.codex_home)}
    found = problems(config, {s.name for s in config.sessions if s.thread_id in logs})
    for _, message in found:
        print(message, file=sys.stderr)
    print(f"{len(config.sessions)} sessions, from {config.start} to {config.end or 'manual stop'}, data in {config.data_dir}")
    return 1 if found else 0


def _alerts(args, store):
    def show(alert):
        print(f"{alert['ts']} {alert['kind'].upper()} {alert['text']}", flush=True)
    if not args.follow:
        for alert in report.within(store.read("alerts.jsonl"), args.since, args.until):
            show(alert)
        return
    path = store.path("alerts.jsonl")
    position = path.stat().st_size if path.exists() else 0
    recording = last = None
    while True:
        if path.exists() and path.stat().st_size > position:
            with open(path, "rb") as handle:
                handle.seek(position)
                for line in handle:
                    if not line.endswith(b"\n"):
                        break
                    position += len(line)
                    alert = json.loads(line)
                    last = alert["kind"]
                    show(alert)
        alive = store.owner("record") is not None
        if sys.platform.startswith("linux") and not alive and recording is not False and last != "record_stopped":
            show({"ts": now(), "kind": "not_recording", "text": "record is not running: silence proves nothing"})
        recording = alive
        time.sleep(1)


def main(argv=None):
    args = _parser().parse_args(argv)
    try:
        if args.command == "sessions":
            return _sessions(args)
        config = load(args.config)
        if args.command == "check":
            return _check(config)
        if args.command == "record":
            found = Recorder(config).run(once=args.once)
            for _, message in found:
                print(message, file=sys.stderr)
            return 1 if found else 0
        if args.command == "resources":
            if not sys.platform.startswith("linux"):
                raise ConfigError("the resources command needs Linux (/proc)")
            Sampler(config, args.observer_pid).run(args.samples)
            return 0
        args.since, args.until = (utc(v) if v else None for v in (args.since, args.until))
        store = Store(config.data_dir)
        if args.command == "alerts":
            _alerts(args, store)
            return 0
        events = report.within(store.events(), args.since, args.until)
        if args.command == "trace":
            lines = report.trace(events, args.session)
            print("\n".join(lines) or f"no event for {args.session}")
            return 0 if lines else 1
        if args.command == "prompts":
            rows = [r for r in report.prompts(events, config.known_prefixes, {s.name for s in config.sessions if s.coordinator})
                    if args.session in (None, r["session"])]
            print(json.dumps(rows, ensure_ascii=False, indent=2))
            return 0 if rows else 1
        samples = report.within(store.read("resources.jsonl"), args.since, args.until)
        print(json.dumps({"schema": SCHEMA_VERSION, "profile": report.profile(events), "turns": report.turns(events),
                          "compactions": report.compactions(events), "tokens": report.tokens(events), "resources": report.resources(samples)}, ensure_ascii=False, indent=2))
        return 0 if events else 1
    except (ConfigError, Busy) as error:
        print(f"agent-observer: {error}", file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        return 0
    except BrokenPipeError:
        sys.stderr.close()
        return 0
