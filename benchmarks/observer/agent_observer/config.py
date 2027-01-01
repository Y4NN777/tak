"""Mission configuration, read from a TOML file."""
import os
import re
import tomllib
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path


class ConfigError(ValueError):
    pass


def utc(value):
    """Normalise a date to the 'YYYY-MM-DDTHH:MM:SS' UTC form used in every file."""
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError as error:
            raise ConfigError(f"invalid date: {value}") from error
    if not isinstance(value, datetime):
        raise ConfigError(f"invalid date: {value}")
    if value.tzinfo:
        value = value.astimezone(timezone.utc)
    return value.strftime("%Y-%m-%dT%H:%M:%S")


def expand(value, base):
    path = Path(os.path.expanduser(os.path.expandvars(str(value))))
    return path if path.is_absolute() else (base / path).resolve()


@dataclass
class Session:
    name: str
    thread_id: str
    repo: Path | None = None
    coordinator: bool = False


@dataclass
class Config:
    data_dir: Path
    start: str
    end: str | None
    poll_seconds: float
    codex_home: Path
    watch_roots: list
    sessions: list
    snapshot_paths: list
    snapshot_extensions: tuple
    snapshot_max_bytes: int
    ref: str | None
    alert_commands: list
    known_prefixes: tuple
    resources: dict = field(default_factory=dict)

    @property
    def by_thread(self):
        return {s.thread_id: s for s in self.sessions}


def _texts(value):
    return isinstance(value, list) and all(isinstance(v, str) and v for v in value)


def _number(value):
    return type(value) in (int, float) and value >= 0


TYPES = {
    "a list of texts": (_texts, {"watch_roots", "paths", "extensions", "commands", "known_prefixes", "observer_processes", "containers"}),
    "a text": (lambda v: isinstance(v, str) and v, {"data_dir", "home", "name", "thread_id", "repo", "ref", "disk_path"}),
    "a number": (_number, {"disk_free_gb_min", "memory_available_mb_min", "memory_pressure_max", "repeat_seconds"}),
    "a positive number": (lambda v: _number(v) and v > 0, {"poll_seconds", "interval_seconds", "max_bytes"}),
    "true or false": (lambda v: isinstance(v, bool), {"coordinator"}),
}
SECTIONS = {
    "observer": {"data_dir", "start", "end", "poll_seconds"},
    "codex": {"home", "watch_roots"},
    "sessions": {"name", "thread_id", "repo", "coordinator"},
    "snapshots": {"paths", "extensions", "max_bytes"},
    "git": {"ref"},
    "alerts": {"commands", "known_prefixes"},
    "resources": {"interval_seconds", "disk_path", "disk_free_gb_min", "memory_available_mb_min",
                  "memory_pressure_max", "repeat_seconds", "observer_processes", "containers"},
}
RESOURCE_DEFAULTS = {
    "interval_seconds": 5, "disk_path": "/", "disk_free_gb_min": 30, "memory_available_mb_min": 2500,
    "memory_pressure_max": 10, "repeat_seconds": 600, "observer_processes": ["claude"], "containers": [],
}


def load(path):
    path = Path(path).expanduser().resolve()
    try:
        raw = tomllib.loads(path.read_text())
    except OSError as error:
        raise ConfigError(f"cannot read {path}: {error.strerror}") from error
    except tomllib.TOMLDecodeError as error:
        raise ConfigError(f"{path}: {error}") from error
    for section, content in raw.items():
        if section not in SECTIONS:
            raise ConfigError(f"unknown section: {section}")
        if not isinstance(content, list if section == "sessions" else dict):
            raise ConfigError(f"section {section} must be written [[sessions]]" if section == "sessions"
                              else f"section {section} must be written [{section}]")
        for item in content if isinstance(content, list) else [content]:
            unknown = set(item) - SECTIONS[section]
            if unknown:
                raise ConfigError(f"unknown key in {section}: {', '.join(sorted(unknown))}")
            for expected, (valid, keys) in TYPES.items():
                for key in keys & set(item):
                    if not valid(item[key]):
                        raise ConfigError(f"{section}.{key} must be {expected}")
    base = path.parent
    observer, codex = raw.get("observer", {}), raw.get("codex", {})
    if "start" not in observer:
        raise ConfigError("observer.start is required")
    sessions = []
    for item in raw.get("sessions", []):
        if not item.get("name") or not item.get("thread_id"):
            raise ConfigError("each session needs a name and a thread_id")
        sessions.append(Session(item["name"], item["thread_id"],
                                expand(item["repo"], base) if item.get("repo") else None,
                                bool(item.get("coordinator"))))
    if not sessions:
        raise ConfigError("at least one [[sessions]] entry is required")
    for attribute in ("name", "thread_id"):
        values = [getattr(s, attribute) for s in sessions]
        if len(set(values)) != len(values):
            raise ConfigError(f"duplicate session {attribute}")
    alerts, snapshots = raw.get("alerts", {}), raw.get("snapshots", {})
    try:
        commands = [re.compile(p) for p in alerts.get("commands", [])]
    except re.error as error:
        raise ConfigError(f"invalid pattern in alerts.commands: {error}") from error
    start = utc(observer["start"])
    end = utc(observer["end"]) if observer.get("end") else None
    if end and end <= start:
        raise ConfigError("observer.end must be after observer.start")
    result = Config(
        data_dir=expand(observer.get("data_dir", "data"), base), start=start, end=end,
        poll_seconds=float(observer.get("poll_seconds", 4)),
        codex_home=expand(codex.get("home", "~/.codex"), base),
        watch_roots=[expand(p, base) for p in codex.get("watch_roots", [])],
        sessions=sessions,
        snapshot_paths=[expand(p, base) for p in snapshots.get("paths", [])],
        snapshot_extensions=tuple(snapshots.get("extensions", [".md", ".txt", ".tsv", ".json", ".log"])),
        snapshot_max_bytes=int(snapshots.get("max_bytes", 1_000_000)),
        ref=raw.get("git", {}).get("ref"),
        alert_commands=commands, known_prefixes=tuple(alerts.get("known_prefixes", [])),
        resources={**RESOURCE_DEFAULTS, **raw.get("resources", {})})
    observed = [result.codex_home, *result.watch_roots, *result.snapshot_paths, *(s.repo for s in sessions if s.repo)]
    for folder in observed:
        if result.data_dir.resolve().is_relative_to(folder.resolve()):
            raise ConfigError(f"data_dir must stay outside what is observed: {result.data_dir} is inside {folder}")
    return result
