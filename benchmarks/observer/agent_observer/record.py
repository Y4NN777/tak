"""Follows the session logs and records events, alerts, file versions and git references."""
import hashlib
import json
import os
import re
import signal
import subprocess
import time
from pathlib import Path

from . import codex
from .redact import redact
from .store import Store, now


# Commands that only read, write a local file, commit or type in a terminal.
QUIET = re.compile(r"^(?:(?:do|then|else|sudo|time|[({!])\s+|\w+=\S*\s+)*"
                   r"(?:(?:cd|cat|head|tail|ls|rg|grep|find|sed|tee|wc|sort|apply_patch)\b|tmux\s+(?:send-keys|paste-buffer)"
                   r"|git\b[^\n]*?\s(?:commit|show|log|diff|status|grep|add)\b)")
SEGMENT = re.compile(r"(?:'[^']*'|\"(?:\\.|[^\"\\])*\"|\\.|[^'\"\\|;&\n])+", re.S)
HEREDOC = re.compile(r"<<-?\s*['\"]?(\w+)['\"]?[^\n]*\n.*?(?:\n\s*\1(?=\n|$)|\Z)", re.S)


def alerting(command, patterns):
    """True if one step of a shell command matches, leaving out steps that only read or write text."""
    def body(match):
        start = SEGMENT.findall(command[:match.start()] or " ")[-1:]
        return "\n" if start and QUIET.match(start[0].strip()) else match[0]
    steps = (step.strip() for step in SEGMENT.findall(HEREDOC.sub(body, command)))
    return any(not QUIET.match(step) and any(p.search(step) for p in patterns) for step in steps)


def resolve(repo, ref):
    """Short commit of a local reference. Empty if it does not exist, None if Git did not answer."""
    try:
        return subprocess.run(["git", "-C", str(repo), "rev-parse", "--verify", "--quiet", "--short", ref], capture_output=True,
                              text=True, timeout=10, env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"}).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return None


def problems(config, found):
    """What the configuration names but the machine does not have: (kind, message)."""
    result = [("session_missing", f"no log found for {s.name} ({s.thread_id})") for s in config.sessions if s.name not in found]
    result += [("folder_missing", f"{s.name}: folder not found: {s.repo}") for s in config.sessions if s.repo and not s.repo.is_dir()]
    result += [("path_missing", f"snapshot path not found: {p}") for p in config.snapshot_paths if not p.exists()]
    if config.ref:
        repos = [s for s in config.sessions if s.repo and s.repo.is_dir()]
        result += [("ref_missing", f"{s.name}: reference not found: {config.ref}") for s in repos if not resolve(s.repo, config.ref)]
        if not repos:
            result.append(("ref_missing", f"no session has a repo in which to follow {config.ref}"))
    return result


class Recorder:
    def __init__(self, config):
        self.config = config
        self.store = Store(config.data_dir)
        self.store.lock("record")
        self.launched = now()
        self.state = self.store.load_state()
        for key in ("files", "translators", "versions", "refs"):
            self.state.setdefault(key, {})
        self.logs, self.ignored = {}, set()
        self.stopping = False

    # Sessions

    def find_sessions(self):
        for log in codex.discover(self.config.codex_home, self.logs.keys() | self.ignored):
            name, role = self._identify(log)
            if not name:
                self.ignored.add(log.path)
                continue
            self.logs[log.path] = (name, role)
            if role == "unknown":
                self.store.alert("new_session", f"{name} started in {log.cwd}", session=name)

    def _identify(self, log):
        known = self.config.by_thread
        if log.validator:
            parent = known.get(log.parent_id)
            return (parent.name, "validator") if parent else (None, None)
        if log.thread_id in known:
            return known[log.thread_id].name, "agent"
        inside = any(Path(log.cwd).is_relative_to(root) for root in self.config.watch_roots)
        if inside and log.started >= self.config.start:
            return "N-" + log.thread_id[-6:], "unknown"
        return None, None

    # Events

    def follow(self, path, name, role):
        progress = self.state["files"].setdefault(str(path), [0, 0])
        try:
            size = os.path.getsize(path)
            if size < progress[0]:
                self.store.alert("log_truncated", f"{name}: log shorter than before, read again", session=name)
                progress[:] = [0, 0]
            if size == progress[0]:
                return
            handle = open(path, "rb")
        except FileNotFoundError:
            return
        translator = codex.Translator(self.state["translators"].setdefault(str(path), {}))
        with handle, self.store.open("events.jsonl") as output:
            handle.seek(progress[0])
            for raw in handle:
                if not raw.endswith(b"\n"):
                    break  # The agent is still writing this line.
                try:
                    record = json.loads(raw)
                except ValueError:
                    record = None
                ts = str(record.get("timestamp") or "")[:19] if isinstance(record, dict) else ""
                if self.config.end and ts > self.config.end:
                    break  # Left unread, so a later end can pick it up.
                progress[0] += len(raw)
                progress[1] += 1
                if not isinstance(record, dict) or not isinstance(record.get("payload"), dict):
                    continue
                event = translator.translate(record)
                if not event or ts < self.config.start:
                    continue
                event = {"session": name, "role": role, "line": progress[1], "ts": ts, **event}
                if role == "validator":
                    event["thread"] = path.name[-12:-6]
                output.write(json.dumps(event, ensure_ascii=False) + "\n")
                if ts >= self.launched and role != "validator":
                    self._alert_on(event)

    def _alert_on(self, event):
        kind, name, text = event["kind"], event["session"], event.get("text", "")
        where = {"session": name, "line": event["line"]}
        if kind == "permission" and event["before"]:
            self.store.alert("permission", f"{name} {event['before']} -> {event['after']}", **where)
        elif kind in ("question", "turn_aborted", "error", "stream_error"):
            self.store.alert(kind, f"{name} {text}", **where)
        elif kind == "incoming_message":
            coordinator = any(s.coordinator and s.name == name for s in self.config.sessions)
            if coordinator:
                self.store.alert("coordinator_message", f"{name} {text}", **where)
            elif not text.startswith(self.config.known_prefixes or ("\0",)):
                self.store.alert("unsigned_message", f"{name} {text}", **where)
        elif kind == "command" and alerting(text, self.config.alert_commands):
            self.store.alert("command", f"{name} {text}", **where)

    # Files and references

    def snapshot(self):
        for root in self.config.snapshot_paths:
            files = [root] if root.is_file() else sorted(p for p in root.rglob("*") if p.is_file())
            for path in files:
                self._snapshot_file(path, explicit=path == root)

    def _snapshot_file(self, path, explicit):
        try:
            info = path.stat()
            skip = path.name.startswith(".env") or path.is_symlink() or info.st_size > self.config.snapshot_max_bytes
            if skip or not path.name.endswith(self.config.snapshot_extensions):
                return
            mark = f"{info.st_mtime_ns}:{info.st_size}"
            before = self.state["versions"].get(str(path))
            if before and before[0] == mark:
                return
            content = path.read_bytes()
        except OSError:
            return
        digest = hashlib.sha256(content).hexdigest()
        if before and before[1] == digest:
            self.state["versions"][str(path)] = [mark, digest]
            return
        blob = self.store.path("blobs") / digest
        if not blob.exists():
            blob.parent.mkdir(exist_ok=True, mode=0o700)
            self.store.write(f"blobs/{digest}", redact(content.decode(errors="replace")))
        self.store.append("versions.jsonl", {"ts": now(), "path": str(path), "sha256": digest, "mtime": info.st_mtime})
        self.state["versions"][str(path)] = [mark, digest]
        if before and explicit:
            self.store.alert("file_changed", str(path))

    def references(self):
        if not self.config.ref:
            return
        for session in self.config.sessions:
            if not session.repo:
                continue
            head, before = resolve(session.repo, self.config.ref), self.state["refs"].get(session.name)
            if not head or head == before:
                continue
            self.state["refs"][session.name] = head
            if before:
                self.store.append("events.jsonl", {"session": session.name, "role": "git", "line": 0, "ts": now(),
                                                   "kind": "ref_moved", "ref": self.config.ref, "before": before, "after": head})
                self.store.alert("ref_moved", f"{session.repo.name} {self.config.ref} {before} -> {head}", session=session.name)

    # Loop

    def cycle(self, full=True):
        self.find_sessions()
        for path, (name, role) in list(self.logs.items()):
            self.follow(path, name, role)
        if full:
            self.snapshot()
            self.references()
        self.store.save_state(self.state)

    def problems(self):
        return problems(self.config, {name for name, role in self.logs.values() if role == "agent"})

    def run(self, once=False):
        for number in (signal.SIGINT, signal.SIGTERM):
            signal.signal(number, lambda *_: setattr(self, "stopping", True))
        turn = 0
        while True:
            last = once or self.stopping or bool(self.config.end and now() >= self.config.end)
            self.cycle(full=last or turn % 3 == 0)
            if turn == 0:
                for kind, message in self.problems():
                    self.store.alert(kind, message)
            if last:
                break
            turn += 1
            wake = time.monotonic() + self.config.poll_seconds
            while not self.stopping and time.monotonic() < wake:
                time.sleep(min(0.25, self.config.poll_seconds))
        if not once:
            self.store.alert("record_stopped", "recording stopped on request" if self.stopping else "recording reached observer.end")
        self.store.close()
        return self.problems()
