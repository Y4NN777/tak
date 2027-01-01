"""Read-only summaries of what was recorded. Every function returns plain data."""
from collections import Counter, defaultdict
from datetime import datetime


def within(rows, since=None, until=None):
    return [r for r in rows if (not since or r["ts"] >= since) and (not until or r["ts"] <= until)]


def _seconds(start, end):
    return int((datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds())


def _tokens(events):
    rows = [e for e in events if e["kind"] == "tokens"]
    return {"uncached": sum(e["input"] - e["cached"] for e in rows), "cached": sum(e["cached"] for e in rows),
            "output": sum(e["output"] for e in rows)}


def tokens(events):
    """Cost per session. The automatic validator is kept apart from the agent."""
    sessions = defaultdict(lambda: defaultdict(list))
    for event in events:
        if event["kind"] == "tokens":
            sessions[event["session"]][event["role"]].append(event)
    return {name: {role: _tokens(rows) for role, rows in sorted(roles.items())} for name, roles in sorted(sessions.items())}


def profile(events):
    """How each agent works. `inner_errors_exit_0` is a keyword heuristic to check by hand."""
    sessions = defaultdict(list)
    for event in events:
        if event["role"] in ("agent", "unknown"):
            sessions[event["session"]].append(event)
    result = {}
    for name, rows in sorted(sessions.items()):
        commands, kinds = [e for e in rows if e["kind"] == "command"], Counter(e["kind"] for e in rows)
        counts = [e for e in rows if e["kind"] == "tokens"]
        result[name] = {
            "from": rows[0]["ts"], "to": rows[-1]["ts"], "commands": len(commands),
            "categories": dict(Counter(e["category"] for e in commands).most_common()),
            "non_zero_exits": sum(e["exit"] not in (0, None) for e in commands),
            "inner_errors_exit_0": sum(e["inner_error"] and e["exit"] == 0 for e in commands),
            "repeated_commands": sum(n - 1 for n in Counter(e["text"] for e in commands).values()),
            "command_seconds": round(sum(e["seconds"] for e in commands)),
            "questions": kinds["question"], "incoming_messages": kinds["incoming_message"],
            "turns_completed": kinds["turn_completed"], "turns_aborted": kinds["turn_aborted"],
            "max_context": max((e["input"] for e in counts), default=0),
            "context_window": counts[-1]["context_window"] if counts else None}
    return result


def turns(events):
    """One row per turn, with the idle time since the previous one."""
    result, current, ended = [], {}, {}
    for event in events:
        if event["role"] not in ("agent", "unknown"):
            continue
        name, kind = event["session"], event["kind"]
        if kind == "turn_started":
            current[name] = {"session": name, "line": event["line"], "start": event["ts"], "end": None, "seconds": None,
                             "idle_before": _seconds(ended[name], event["ts"]) if name in ended else None,
                             "outcome": "running", "commands": 0, "items": {}, "tokens": _tokens([]), "failed": [], "request": ""}
            result.append(current[name])
        turn = current.get(name)
        if not turn or turn["end"]:
            continue
        if kind == "command":
            turn["commands"] += 1
            if event["exit"] not in (0, None):
                turn["failed"].append(event["line"])
        elif kind == "item":
            turn["items"][event["name"]] = turn["items"].get(event["name"], 0) + 1
        elif kind == "tokens":
            for key, value in _tokens([event]).items():
                turn["tokens"][key] += value
        elif kind == "incoming_message" and not turn["request"]:
            turn["request"] = " ".join(event["text"].split())[:110]
        elif kind in ("turn_completed", "turn_aborted"):
            turn.update(end=event["ts"], seconds=_seconds(turn["start"], event["ts"]), outcome=kind)
            ended[name] = event["ts"]
    return result


def prompts(events, known_prefixes=(), coordinators=()):
    """Each message an agent received, with what followed until the next one.

    `steer` is True when it arrived while a turn that already had a prompt was running.
    `sender` is "agent" when it starts with a known prefix, otherwise "human or unsigned".
    What follows a prompt is close in time. It is not proof that the prompt caused it.
    """
    result, current, busy = [], {}, {}
    for event in events:
        if event["role"] not in ("agent", "unknown"):
            continue
        name, kind, here = event["session"], event["kind"], {"line": event["line"], "ts": event["ts"]}
        if kind == "turn_started":
            busy[name] = False
        if kind == "incoming_message":
            signed = bool(known_prefixes) and name not in coordinators and event["text"].startswith(tuple(known_prefixes))
            current[name] = {"session": name, **here, "sender": "agent" if signed else "human or unsigned",
                             "steer": busy.get(name, False), "text": event["text"], "replies": [], "questions": [],
                             "commands": 0, "failed": [], "files_changed": 0, "compacted": False, "outcome": "running"}
            busy[name] = True
            result.append(current[name])
            continue
        row = current.get(name)
        if not row:
            continue
        if kind == "agent_message":
            row["replies"].append({**here, "text": event["text"]})
        elif kind == "question":
            row["questions"].append({**here, "text": event["text"]})
        elif kind == "command":
            row["commands"] += 1
            if event["exit"] not in (0, None):
                row["failed"].append(event["line"])
        elif kind == "item" and event["name"] == "FileChange":
            row["files_changed"] += 1
        elif kind == "compaction":
            row["compacted"] = True
        elif kind in ("turn_completed", "turn_aborted"):
            row["outcome"], busy[name] = kind, False
    for row in result:
        later = [r for r in result if r["session"] == row["session"] and r["line"] > row["line"]]
        if row["outcome"] == "running" and later:
            row["outcome"] = "steered" if later[0]["steer"] else "unknown"
    return result


def compactions(events):
    """What happened right after each context compaction.

    `continued_alone` is True when the agent acted again before any new prompt or
    turn, False when a prompt came first, None when nothing followed yet.
    """
    result, waiting = [], {}
    for event in events:
        if event["role"] not in ("agent", "unknown"):
            continue
        name, kind = event["session"], event["kind"]
        row = waiting.get(name)
        if kind == "compaction":
            waiting[name] = {"session": name, "line": event["line"], "ts": event["ts"],
                             "context_before": event["context_before"], "context_after": None, "continued_alone": None,
                             "seconds_to_first_action": None, "first_action": None}
            result.append(waiting[name])
        elif row and kind == "tokens" and row["context_after"] is None:
            row["context_after"] = event["input"]
        elif row and row["continued_alone"] is None:
            if kind in ("incoming_message", "turn_started", "turn_completed", "turn_aborted"):
                row["continued_alone"] = False
            elif kind in ("command", "tool_call", "agent_message", "item", "question"):
                row.update(continued_alone=True, seconds_to_first_action=_seconds(row["ts"], event["ts"]),
                           first_action={"line": event["line"], "kind": kind, "text": " ".join(event.get("text", "").split())[:300]})
    return result


def resources(samples):
    if not samples:
        return {}
    def values(key):
        return [s[key] for s in samples if s[key] is not None] or [0]
    groups = defaultdict(list)
    for sample in samples:
        for name, group in sample["groups"].items():
            groups[name].append(group)
    cpu = values("cpu_percent")
    return {
        "from": samples[0]["ts"], "to": samples[-1]["ts"], "samples": len(samples),
        "cpu_percent_mean": round(sum(cpu) / len(cpu)), "cpu_percent_max": round(max(cpu)), "load_max": max(values("load")),
        "memory_available_mb_min": min(values("memory_available_mb")), "swap_used_mb_max": max(values("swap_used_mb")),
        "disk_free_gb": [samples[0]["disk_free_gb"], min(values("disk_free_gb")), samples[-1]["disk_free_gb"]],
        "groups": {n: {"cpu_s": round(sum(g["cpu_s"] for g in rows)), "memory_mb_max": round(max(g["memory_mb"] for g in rows)),
                       "processes_max": max(g["processes"] for g in rows), "written_mb": round(sum(g["written_mb"] for g in rows))}
                   for n, rows in sorted(groups.items())}}


def trace(events, session):
    lines = []
    for event in events:
        if event["session"] == session and event["kind"] not in ("tokens",):
            extra = f" exit={event['exit']}" if "exit" in event else ""
            text = event.get("text") or " -> ".join(str(event[k]) for k in ("before", "after") if k in event)
            lines.append(f"L{event['line']} {event['ts'][11:]} {event['role']}/{event['kind']}{extra} {' '.join(text.split())[:420]}".rstrip())
    return lines
