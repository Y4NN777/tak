"""Codex adapter: finds session logs and turns their lines into common events.

Supporting another agent means writing a module with the same two functions:
`discover()` and `Translator.translate()`. Nothing else knows the Codex format.
"""
import json
import re
from dataclasses import dataclass
from pathlib import Path

from .redact import redact

CATEGORIES = [
    ("pilot", r"send-keys|paste-buffer"),
    ("commit", r"\bgit\b[^|;&\n]*\bcommit\b(?!})"),
    ("push", r"\bgit\b[^|;&\n]*\bpush\b"),
    ("merge_request", r"glab\s+mr\s+(create|update|merge)|gh\s+pr\s+(create|edit|merge)|(merge_requests|pulls)\S*.*-X\s*(POST|PUT|PATCH)"),
    ("test", r"\b(test|pytest|cargo|zig build|vitest|jest|check)\b"),
    ("write", r"cat >|write_text|sed -i|tee |apply_patch"),
    ("search", r"\b(rg|grep|find)\b"),
    ("read", r"\b(cat|head|tail|sed -n|git show|git diff|git log|ls)\b"),
]
INNER_ERROR = re.compile(r"(?i)traceback|command not found|permission denied|no such file|fatal:|panicked|operation not permitted")
THREAD_ID = re.compile(r"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$")
TOKENS = ("input_tokens", "cached_input_tokens", "output_tokens")


@dataclass
class Log:
    path: Path
    thread_id: str
    parent_id: str | None
    cwd: str
    started: str
    validator: bool


def describe(path):
    """Read the first line of a log. None if it is not ready or not a session."""
    try:
        with open(path, errors="replace") as handle:
            payload = json.loads(handle.readline()).get("payload") or {}
    except (OSError, ValueError, AttributeError):
        return None
    match = THREAD_ID.search(path.name)
    if not match or not isinstance(payload, dict):
        return None
    return Log(path, match[1], payload.get("parent_thread_id"), str(payload.get("cwd") or ""),
               str(payload.get("timestamp") or "")[:19], payload.get("thread_source") == "guardian_review")


def discover(home, known=()):
    """Yield the description of every session log that is not in `known`."""
    for path in sorted(Path(home).glob("sessions/*/*/*/rollout-*.jsonl")):
        if path not in known:
            log = describe(path)
            if log:
                yield log


def records(path):
    """Yield (line number, record) for each readable line."""
    with open(path, errors="replace") as handle:
        for number, line in enumerate(handle, 1):
            try:
                record = json.loads(line)
            except ValueError:
                continue
            if isinstance(record, dict) and isinstance(record.get("payload"), dict):
                yield number, record


def category(command):
    return next((name for name, pattern in CATEGORIES if re.search(pattern, command)), "other")


def _text(item):
    return " ".join(part.get("text", "") for part in item.get("content") or [] if isinstance(part, dict))


def _command(item):
    command = item.get("command")
    return str(command[-1]) if isinstance(command, list) and command else str(command or "")


class Translator:
    """Keeps the little state a translation needs: permission, token total, context size."""

    def __init__(self, state=None):
        self.state = state if state is not None else {}

    def translate(self, record):
        """Return an event dict without session, line and ts, or None."""
        payload, outer = record["payload"], record.get("type")
        kind, item = payload.get("type"), payload.get("item") or {}
        if outer == "turn_context":
            sandbox = payload.get("sandbox_policy")
            sandbox = sandbox.get("type") if isinstance(sandbox, dict) else sandbox
            value = f"{payload.get('approval_policy')}/{sandbox}"
            before, self.state["permission"] = self.state.get("permission"), value
            return None if before == value else {"kind": "permission", "before": before, "after": value}
        if kind == "task_started":
            return {"kind": "turn_started"}
        if kind in ("task_complete", "turn_aborted", "error", "stream_error"):
            message = payload.get("last_agent_message") or payload.get("message") or payload.get("reason")
            return {"kind": {"task_complete": "turn_completed"}.get(kind, kind), "text": redact(message)[:6000]}
        if kind == "token_count" and payload.get("info"):
            return self._tokens(payload["info"])
        if kind == "function_call":
            name = str(payload.get("name"))
            return {"kind": "question" if "request_user_input" in name else "tool_call", "name": name,
                    "text": redact(payload.get("arguments"))[:3000]}
        if kind != "item_completed":
            return None
        what = item.get("type")
        if what == "CommandExecution":
            command, output = _command(item), str(item.get("aggregated_output") or "")
            duration = item.get("duration") or {}
            return {"kind": "command", "category": category(command), "exit": item.get("exit_code"),
                    "seconds": round(duration.get("secs", 0) + duration.get("nanos", 0) / 1e9, 1),
                    "inner_error": bool(INNER_ERROR.search(output)), "output_size": len(output),
                    "text": redact(command)[:2500]}
        if what in ("AgentMessage", "UserMessage"):
            return {"kind": "agent_message" if what == "AgentMessage" else "incoming_message",
                    "text": redact(_text(item))[:6000]}
        if what == "ContextCompaction":
            return {"kind": "compaction", "context_before": self.state.get("context")}
        if what and what != "Reasoning":
            detail = {k: item.get(k) for k in ("server", "tool", "status", "query", "arguments") if item.get(k) is not None}
            if item.get("changes"):
                detail["files"] = list(item["changes"])  # Paths only: the content stays in the log.
            return {"kind": "item", "name": what, "text": redact(json.dumps(detail, ensure_ascii=False))[:800]}
        return None

    def _tokens(self, info):
        total, last = info.get("total_token_usage") or {}, info.get("last_token_usage") or {}
        total = [total.get(k) or 0 for k in TOKENS]
        if total == self.state.get("total"):
            return None  # Codex repeats a count when only the quota changed.
        self.state["total"] = total
        entered, cached, output = (last.get(k) or 0 for k in TOKENS)
        self.state["context"] = entered
        return {"kind": "tokens", "input": entered, "cached": cached, "output": output,
                "context_window": info.get("model_context_window")}
