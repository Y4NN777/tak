"""Machine sampler (Linux, /proc). Attributes processes to sessions.

Of each process environment, only CODEX_THREAD_ID is used. Nothing else is kept.
"""
import json
import os
import signal
import subprocess
import time

from .store import Store, now

TICKS, PAGE = os.sysconf("SC_CLK_TCK"), os.sysconf("SC_PAGE_SIZE")
TERMINALS = ("gnome-terminal", "tmux", "konsole", "xterm", "alacritty", "kitty", "wezterm")


def _read(path):
    try:
        with open(path, "rb") as handle:
            return handle.read()
    except OSError:
        return b""


def processes():
    """Return {pid: (parent, start, name, cpu ticks, resident bytes)}."""
    table = {}
    for entry in os.listdir("/proc"):
        if entry.isdigit():
            raw = _read(f"/proc/{entry}/stat")
            if raw:
                head, tail = raw.rsplit(b")", 1)
                f = tail.split()
                table[int(entry)] = (int(f[1]), int(f[19]), head.split(b"(", 1)[1].decode(errors="replace"),
                                     int(f[11]) + int(f[12]), int(f[21]) * PAGE)
    return table


def observer_root(table, names):
    """Nearest ancestor with one of these names: the agent that runs the observation."""
    pid = os.getpid()
    while pid in table and pid > 1:
        if table[pid][2] in names:
            return pid
        pid = table[pid][0]
    return os.getpid()


def attribute(pid, table, observers, threads, environ=None):
    """Name the group of a process.

    Ancestry comes first: a terminal opened from an agent inherits its
    CODEX_THREAD_ID, so trusting the variable alone charges that agent for
    everything started there, including this observer. Terminals above the
    nearest Codex do not matter: that Codex sets the variable itself.
    """
    current, terminal = pid, False
    while current in table and current > 1:
        if current in observers:
            return "observer"
        if current != pid and table[current][2] == "codex":
            break
        terminal = terminal or table[current][2].startswith(TERMINALS)
        current = table[current][0]
    if not terminal:
        for variable in (environ or (lambda p: _read(f"/proc/{p}/environ")))(pid).split(b"\0"):
            if variable.startswith(b"CODEX_THREAD_ID="):
                return threads.get(variable[16:].decode(errors="replace"), "codex-other")
    name = table[pid][2]
    return "codex-shared" if name == "codex" else "vm-unassigned" if "qemu" in name else "rest"


class Sampler:
    def __init__(self, config, observer_pid=None):
        self.config, self.options = config, config.resources
        self.store = Store(config.data_dir)
        self.store.lock("resources")
        self.threads = {s.thread_id: s.name for s in config.sessions}
        self.observer = observer_pid or observer_root(processes(), self.options["observer_processes"])
        self.groups, self.previous, self.cpu, self.alerted, self.turn = {}, {}, None, {}, 0
        self.containers, self.stopping = {}, False

    def sample(self):
        table, groups = processes(), {}
        recorder = self.store.owner("record")  # It may run outside the observing agent.
        observers = {self.observer, os.getpid(), *(recorder or ())[:1]}
        for pid, (_, start, _, ticks, resident) in table.items():
            key = (pid, start)
            if key == recorder:
                self.groups[key] = "observer"
            elif key not in self.groups:
                self.groups[key] = attribute(pid, table, observers, self.threads)
            name = self.groups[key]
            group = groups.setdefault(name, {"cpu_s": 0.0, "memory_mb": 0, "processes": 0, "written_mb": 0})
            written = 0
            if name != "rest":
                for line in _read(f"/proc/{pid}/io").splitlines():
                    if line.startswith(b"write_bytes:"):
                        written = int(line[12:])
            # A process first seen at the first sample has an unknown past: count from now.
            base = self.previous.get(key, (0, 0) if self.turn else (ticks, written))
            group["cpu_s"] += (ticks - base[0]) / TICKS
            group["written_mb"] += max(0, written - base[1]) / 2**20
            group["memory_mb"] += resident / 2**20
            group["processes"] += 1
            self.previous[key] = (ticks, written)
        alive = {(pid, row[1]) for pid, row in table.items()}
        self.previous = {k: v for k, v in self.previous.items() if k in alive}
        self.groups = {k: v for k, v in self.groups.items() if k in alive}
        if self.options["containers"] and self.turn % 3 == 0:
            self.containers = self._containers()
        self.turn += 1
        return {"ts": now(), **self._machine(), "groups": {
            n: {k: round(v, 2) for k, v in g.items()} for n, g in groups.items()}, "containers": self.containers}

    def _machine(self):
        memory = {line.split(":")[0]: int(line.split()[1]) for line in _read("/proc/meminfo").decode().splitlines()}
        disk = os.statvfs(self.options["disk_path"])
        pressure = {}
        for name in ("cpu", "memory", "io"):
            pressure[name] = {line.split()[0]: float(line.split()[2].split("=")[1])
                              for line in _read(f"/proc/pressure/{name}").decode().splitlines()}
        ticks = [int(v) for v in _read("/proc/stat").splitlines()[0].split()[1:9]]
        busy = None
        if self.cpu and sum(ticks) > sum(self.cpu):
            idle = ticks[3] + ticks[4] - self.cpu[3] - self.cpu[4]
            busy = round(100 * (1 - idle / (sum(ticks) - sum(self.cpu))), 1)
        self.cpu = ticks
        return {"cpu_percent": busy, "load": round(os.getloadavg()[0], 2),
                "memory_available_mb": memory["MemAvailable"] // 1024,
                "swap_used_mb": (memory["SwapTotal"] - memory["SwapFree"]) // 1024,
                "disk_free_gb": round(disk.f_bavail * disk.f_frsize / 1e9, 1), "pressure": pressure}

    def _containers(self):
        try:
            result = subprocess.run(["docker", "stats", "--no-stream", "--format", "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}"],
                                   capture_output=True, text=True, timeout=12)
        except (OSError, subprocess.TimeoutExpired):
            return None
        if result.returncode:
            return None
        rows = [line.split("|") for line in result.stdout.splitlines()]
        return {r[0]: r[1:] for r in rows if any(word.lower() in r[0].lower() for word in self.options["containers"])}

    def check(self, sample):
        full = sample["pressure"].get("memory", {}).get("full", 0)
        for kind, wrong, text in (
            ("disk", sample["disk_free_gb"] < self.options["disk_free_gb_min"], f"{sample['disk_free_gb']} GB free on disk"),
            ("memory", sample["memory_available_mb"] < self.options["memory_available_mb_min"], f"{sample['memory_available_mb']} MB of memory available"),
            ("memory_pressure", full > self.options["memory_pressure_max"], f"memory pressure {full} %"),
            ("containers_unreadable", sample["containers"] is None, "docker did not answer: containers are not measured"),
        ):
            if wrong and time.monotonic() - self.alerted.get(kind, float("-inf")) >= self.options["repeat_seconds"]:
                self.alerted[kind] = time.monotonic()
                self.store.alert(kind, text)

    def run(self, samples=None):
        for number in (signal.SIGINT, signal.SIGTERM):
            signal.signal(number, lambda *_: setattr(self, "stopping", True))
        while not self.stopping:
            sample = self.sample()
            self.store.append("resources.jsonl", sample)
            self.check(sample)
            if (samples and self.turn >= samples) or (self.config.end and now() >= self.config.end):
                break
            wake = time.monotonic() + self.options["interval_seconds"]
            while not self.stopping and time.monotonic() < wake:
                time.sleep(0.25)
        self.store.close()
