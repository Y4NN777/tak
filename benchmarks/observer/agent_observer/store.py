"""Files written by the observer. Everything stays private, inside data_dir."""
import fcntl
import json
import os
import time


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime())


class Busy(RuntimeError):
    pass


def started(pid):
    """Start time of a process, None if it is gone. Tells a reused pid apart (Linux)."""
    try:
        with open(f"/proc/{pid}/stat", "rb") as handle:
            return int(handle.read().rsplit(b")", 1)[1].split()[19])
    except (OSError, IndexError):
        return None


class Store:
    def __init__(self, data_dir):
        self.dir = data_dir
        self.dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        self._locks = []

    def path(self, name):
        return self.dir / name

    def lock(self, name):
        handle = self.open(name + ".lock", "a")
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            handle.close()
            raise Busy(f"another '{name}' process already writes to {self.dir}") from error
        handle.truncate(0)
        handle.write(f"{os.getpid()} {started(os.getpid())}")
        handle.flush()
        self._locks.append(handle)

    def owner(self, name):
        """(pid, start) of the live process holding this lock, or None (Linux)."""
        try:
            pid, start = self.path(name + ".lock").read_text().split()
        except (OSError, ValueError):
            return None
        return (int(pid), int(start)) if start != "None" and started(int(pid)) == int(start) else None

    def close(self):
        while self._locks:
            handle = self._locks.pop()
            handle.truncate(0)
            handle.close()

    def open(self, name, mode="a"):
        flags = os.O_WRONLY | os.O_CREAT | (os.O_APPEND if mode == "a" else os.O_TRUNC)
        handle = os.fdopen(os.open(self.path(name), flags, 0o600), mode)
        if mode == "a" and name.endswith(".jsonl") and handle.tell():
            with open(self.path(name), "rb") as existing:
                existing.seek(-1, os.SEEK_END)
                if existing.read(1) != b"\n":
                    handle.write("\n")  # A write was cut: do not glue the next line to it.
        return handle

    def write(self, name, text):
        """All or nothing: a stop or a full disk never leaves half a file."""
        with self.open(name + ".tmp", "w") as handle:
            handle.write(text)
        os.replace(self.path(name + ".tmp"), self.path(name))

    def append(self, name, record):
        with self.open(name) as handle:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")

    def alert(self, kind, message, **detail):
        self.append("alerts.jsonl", {"ts": now(), "kind": kind, "text": " ".join(message.split())[:420], **detail})

    def read(self, name):
        """Yield records, skipping a torn last line."""
        try:
            handle = open(self.path(name), errors="replace")
        except FileNotFoundError:
            return
        with handle:
            for line in handle:
                try:
                    yield json.loads(line)
                except ValueError:
                    continue

    def events(self):
        """A stop between two writes can replay lines: keep each event once."""
        seen = set()
        for event in self.read("events.jsonl"):
            key = (event["session"], event["line"], event["kind"], event["ts"], event.get("thread"))
            if key not in seen:
                seen.add(key)
                yield event

    def save_state(self, state):
        self.write("state.json", json.dumps(state))

    def load_state(self):
        try:
            return json.loads(self.path("state.json").read_text())
        except FileNotFoundError:
            return {}
