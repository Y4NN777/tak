"""Run with: python3 -m unittest discover -s tests"""
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from agent_observer import codex, config, report, resources  # noqa: E402
from agent_observer.cli import main  # noqa: E402
from agent_observer.record import Recorder, alerting  # noqa: E402
from agent_observer.redact import MASK, redact  # noqa: E402
from agent_observer.store import Busy, Store  # noqa: E402

LEAD, WORKER, CHECKER, STRANGER = (f"0000000{n}-0000-7000-8000-00000000000{n}" for n in "1234")


def line(ts, kind, outer="event_msg", **payload):
    return json.dumps({"timestamp": f"2030-01-01T{ts}.000Z", "type": outer, "payload": {"type": kind, **payload}}) + "\n"


def item(ts, what, **content):
    return line(ts, "item_completed", item={"type": what, **content})


def count(ts, total, last):
    keys = ("input_tokens", "cached_input_tokens", "output_tokens")
    return line(ts, "token_count", info={"total_token_usage": dict(zip(keys, total)), "last_token_usage": dict(zip(keys, last)),
                                         "model_context_window": 1000})


class Case(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.repo = self.root / "repo"
        (self.repo / "notes").mkdir(parents=True)
        self.logs = self.root / "codex/sessions/2030/01/01"
        self.logs.mkdir(parents=True)

    def log(self, thread, *lines, cwd=None, started="10:00:00", **meta):
        path = self.logs / f"rollout-2030-01-01T10-00-00-{thread}.jsonl"
        path.write_text(line(started, None, "session_meta", id=thread, cwd=str(cwd or self.repo),
                             timestamp=f"2030-01-01T{started}.000Z", **meta) + "".join(lines))
        return path

    def config(self, extra="", observer=""):
        path = self.root / "observer.toml"
        path.write_text(f"""
[observer]
start = "2030-01-01T09:00:00"
{observer}
[codex]
home = "codex"
watch_roots = ["repo"]
[[sessions]]
name = "S00"
thread_id = "{LEAD}"
coordinator = true
[[sessions]]
name = "S01"
thread_id = "{WORKER}"
repo = "repo"
{extra}""")
        return path

    def recorder(self, extra="", launched="2030-01-01T09:00:00"):
        recorder = Recorder(config.load(self.config(extra)))
        recorder.launched = launched
        self.addCleanup(recorder.store.close)
        return recorder

    def rows(self, name):
        return list(Store(self.root / "data").read(name))

    def alerts(self):
        return [a["kind"] for a in self.rows("alerts.jsonl")]


class RedactTest(unittest.TestCase):
    def test_masks_secrets(self):
        for secret, text in {
            "abc123xyz": 'export API_KEY="abc123xyz"', "s3cr3t-value": "password: s3cr3t-value",
            "tok_987654321": "Authorization: Bearer tok_987654321", "hunter22": "https://bob:hunter22@host/x",
            "glpat-abcdefghijkl": "use glpat-abcdefghijkl now", "qwertyuiop": "tool --token qwertyuiop",
            "MIIEabc": "-----BEGIN RSA PRIVATE KEY-----\nMIIEabc\n-----END RSA PRIVATE KEY-----",
            "zzz999zzz": json.dumps({"password": "zzz999zzz"}),
            "fakevalue1": "AWS_SECRET_ACCESS_KEY=fakevalue1", "fakevalue2": "SECRET_KEY=fakevalue2",
            "fakevalue3": "PRIVATE_KEY=fakevalue3", "fakevalue4": "DB_PASS=fakevalue4",
            "fakevalue5": "redis://:fakevalue5@host/0", "fakevalue6": "curl -s -u bob:fakevalue6 https://host",
            "two words": 'password="one two words"', "more words": json.dumps({"a": '{"token": "one more words"}'}),
            "fakevalue7": "password fakevalue7", "fakevalue8": "tool --db-password 'x fakevalue8'",
            "abc12": "Authorization: Bearer abc12",
        }.items():
            with self.subTest(text=text):
                self.assertNotIn(secret, redact(text))
                self.assertIn(MASK, redact(text))

    def test_keeps_ordinary_text(self):
        for text in ("input_tokens 42", "git commit -m 'fix tokens'", "https://host:8080/path", "ask-question-later",
                     "password reset flow", "date -u +%H:%M", "tool --max-tokens 100", '"token_count":42', "tests pass: 12"):
            self.assertEqual(redact(text), text)


class CodexTest(unittest.TestCase):
    def test_categories(self):
        for command, expected in {"git commit -m x": "commit", "git push origin a": "push", "pytest -q": "test", "rg foo": "search",
                                  "cat a.md": "read", "tmux send-keys -t 1 x": "pilot", "sleep 1": "other",
                                  "git rev-parse HEAD^{commit}": "other"}.items():
            self.assertEqual(codex.category(command), expected, command)

    def test_reasoning_is_never_recorded(self):
        record = json.loads(item("10:00:00", "Reasoning", summary=["private"]))
        self.assertIsNone(codex.Translator().translate(record))

    def test_repeated_token_count_is_counted_once(self):
        translator, record = codex.Translator(), json.loads(count("10:00:00", (100, 40, 5), (100, 40, 5)))
        self.assertEqual(translator.translate(record)["input"], 100)
        self.assertIsNone(translator.translate(record))


class RecorderTest(Case):
    def test_events_roles_and_hidden_failure(self):
        self.log(LEAD, item("10:01:00", "UserMessage", content=[{"text": "go"}]))
        self.log(WORKER, line("10:01:00", "task_started"),
                 item("10:01:05", "CommandExecution", command=["bash", "-lc", "drift link || true"], exit_code=0,
                      aggregated_output="fatal: refused", duration={"secs": 2, "nanos": 500000000}),
                 line("10:01:09", "task_complete", last_agent_message="done"))
        self.log(CHECKER, count("10:01:06", (900, 500, 9), (30, 10, 1)), parent_thread_id=WORKER, thread_source="guardian_review")
        self.recorder().cycle()
        events = self.rows("events.jsonl")
        command = next(e for e in events if e["kind"] == "command")
        self.assertEqual((command["line"], command["seconds"], command["exit"], command["inner_error"]), (3, 2.5, 0, True))
        # A validator thread inherits its parent's total: only its own calls count.
        self.assertEqual(report.tokens(events), {"S01": {"validator": {"uncached": 20, "cached": 10, "output": 1}}})
        self.assertEqual(self.alerts(), ["coordinator_message"])

    def test_partial_line_waits_and_restart_adds_nothing(self):
        whole, late = line("10:01:00", "task_started"), line("10:02:00", "task_complete", last_agent_message="ok")
        self.log(LEAD)
        path = self.log(WORKER, whole, late[:30])
        recorder = self.recorder()
        recorder.cycle()
        self.assertEqual([e["kind"] for e in self.rows("events.jsonl")], ["turn_started"])
        with open(path, "a") as handle:
            handle.write(late[30:])
        recorder.cycle()
        recorder.store.close()
        self.recorder().cycle()
        self.assertEqual([e["kind"] for e in self.rows("events.jsonl")], ["turn_started", "turn_completed"])

    def test_replayed_events_are_read_once(self):
        self.log(LEAD)
        self.log(WORKER, line("10:01:00", "task_started"))
        recorder = self.recorder()
        recorder.cycle()
        recorder.state["files"] = {}  # As if the process died before saving its position.
        recorder.cycle()
        self.assertEqual(len(self.rows("events.jsonl")), 2)
        self.assertEqual(len(list(recorder.store.events())), 1)

    def test_alerts(self):
        def context(ts, policy):
            return line(ts, None, "turn_context", approval_policy=policy, sandbox_policy={"type": "read-only"})
        self.log(LEAD)
        self.log(WORKER, context("10:01:00", "on-request"), context("10:02:00", "never"),
                 item("10:03:00", "UserMessage", content=[{"text": "S00: review this"}]),
                 item("10:04:00", "UserMessage", content=[{"text": "yes"}]),
                 item("10:05:00", "CommandExecution", command="helm upgrade app", exit_code=0),
                 item("10:06:00", "CommandExecution", command="cat helm.md", exit_code=0),
                 line("10:07:00", "function_call", name="request_user_input", arguments="{}"))
        self.log(STRANGER)
        extra = '[alerts]\ncommands = ["helm"]\nknown_prefixes = ["S00"]'
        recorder = self.recorder(extra)
        recorder.cycle()
        self.assertEqual(sorted(self.alerts()), ["command", "new_session", "permission", "question", "unsigned_message"])

    def test_old_events_do_not_alert(self):
        self.log(LEAD, item("10:01:00", "UserMessage", content=[{"text": "go"}]))
        self.log(WORKER)
        self.recorder(launched="2030-01-01T11:00:00").cycle()
        self.assertEqual(self.alerts(), [])

    def test_snapshots_keep_each_version_masked_and_private(self):
        self.log(LEAD)
        self.log(WORKER)
        note, environment = self.repo / "notes/a.md", self.repo / "notes/.env.md"
        note.write_text("password: first-secret")
        environment.write_text("x")
        recorder = self.recorder('[snapshots]\npaths = ["repo/notes"]')
        recorder.cycle()
        recorder.cycle()
        note.write_text("second version")
        recorder.cycle()
        versions = self.rows("versions.jsonl")
        self.assertEqual([Path(v["path"]).name for v in versions], ["a.md", "a.md"])
        blob = self.root / "data/blobs" / versions[0]["sha256"]
        self.assertNotIn("first-secret", blob.read_text())
        self.assertEqual(blob.stat().st_mode & 0o777, 0o600)
        self.assertEqual((self.root / "data").stat().st_mode & 0o777, 0o700)

    def test_reference_move(self):
        def git(*words):
            subprocess.run(["git", "-C", str(self.repo), "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", *words],
                           check=True, capture_output=True)
        git("init", "-b", "develop")
        git("commit", "--allow-empty", "-m", "one")
        self.log(LEAD)
        self.log(WORKER)
        recorder = self.recorder('[git]\nref = "develop"')
        recorder.cycle()
        git("commit", "--allow-empty", "-m", "two")
        recorder.cycle()
        self.assertEqual([e["kind"] for e in self.rows("events.jsonl")], ["ref_moved"])

    def test_interrupted_copy_is_never_kept(self):
        self.log(LEAD)
        self.log(WORKER)
        (self.repo / "notes/a.md").write_text("x" * 50000)
        recorder = self.recorder('[snapshots]\npaths = ["repo/notes"]')
        with mock.patch("agent_observer.store.os.replace", side_effect=OSError("disk full")), self.assertRaises(OSError):
            recorder.cycle()
        self.assertEqual(self.rows("versions.jsonl"), [])
        recorder.store.close()
        self.recorder('[snapshots]\npaths = ["repo/notes"]').cycle()
        digest = self.rows("versions.jsonl")[0]["sha256"]
        self.assertEqual((self.root / "data/blobs" / digest).stat().st_size, 50000)

    def test_torn_line_does_not_swallow_the_next(self):
        store = Store(self.root / "data")
        store.append("events.jsonl", {"n": 1})
        with open(self.root / "data/events.jsonl", "a") as handle:
            handle.write('{"n": 2, "te')
        store.append("events.jsonl", {"n": 3})
        self.assertEqual([r["n"] for r in self.rows("events.jsonl")], [1, 3])

    def test_two_validators_on_the_same_line_both_count(self):
        store = Store(self.root / "data")
        for thread in ("aaaaaa", "bbbbbb"):
            store.append("events.jsonl", {"session": "S01", "line": 2, "kind": "tokens", "ts": "t", "thread": thread})
        self.assertEqual(len(list(store.events())), 2)

    def test_commands_are_judged_one_by_one(self):
        loud = ["helm upgrade app | tail -5", "cat v.yaml | kubectl apply -f -", "git commit -m x && kubectl apply -f a",
                "ssh host 'cat v | kubectl apply -f -'", "for a in x; do helm upgrade $a; done", "cat > a <<EOF\nx\nEOF\nhelm list"]
        quiet = ["rg 'helm|kubectl' docs", "git commit -m 'kubectl; helm'", "cat helm.md | head", "cat > a.md <<'EOF'\nkubectl apply\nEOF",
                 "cd helm && ls"]
        patterns = [re.compile("kubectl|helm")]
        self.assertEqual([c for c in loud if not alerting(c, patterns)], [])
        self.assertEqual([c for c in quiet if alerting(c, patterns)], [])

    def test_nothing_is_read_after_the_end(self):
        self.log(LEAD)
        self.log(WORKER, line("10:01:00", "task_started"), line("12:00:00", "task_complete", last_agent_message="late"))
        recorder = Recorder(config.load(self.config(observer='end = "2030-01-01T11:00:00"')))
        recorder.cycle()
        recorder.store.close()
        self.assertEqual([e["kind"] for e in self.rows("events.jsonl")], ["turn_started"])
        self.recorder().cycle()  # A later end picks up where it stopped.
        self.assertEqual([e["kind"] for e in self.rows("events.jsonl")], ["turn_started", "turn_completed"])

    def test_second_recorder_is_refused(self):
        self.recorder()
        with self.assertRaises(Busy):
            self.recorder()


class ReportTest(Case):
    def test_turns_measure_idle_time(self):
        self.log(LEAD)
        self.log(WORKER, line("10:00:10", "task_started"), item("10:00:11", "CommandExecution", command="false", exit_code=1),
                 line("10:01:00", "task_complete"), line("10:21:00", "task_started"))
        self.recorder().cycle()
        first, second = report.turns(self.rows("events.jsonl"))
        self.assertEqual((first["seconds"], first["failed"], first["outcome"]), (50, [3], "turn_completed"))
        self.assertEqual((second["idle_before"], second["outcome"]), (1200, "running"))

    def test_turns_keep_their_cost_and_files(self):
        self.log(LEAD)
        self.log(WORKER, line("10:00:10", "task_started"), count("10:00:20", (100, 40, 5), (100, 40, 5)),
                 item("10:00:30", "FileChange", status="completed", changes={"/x/a.py": {"unified_diff": "+secret body"}}))
        self.recorder().cycle()
        events = self.rows("events.jsonl")
        turn = report.turns(events)[0]
        self.assertEqual((turn["tokens"], turn["items"]), ({"uncached": 60, "cached": 40, "output": 5}, {"FileChange": 1}))
        self.assertIn("/x/a.py", events[-1]["text"])
        self.assertNotIn("secret body", events[-1]["text"])

    def test_prompts_link_steering_replies_and_outcome(self):
        def says(ts, who, text):
            return item(ts, who, content=[{"text": text}])
        self.log(LEAD)
        self.log(WORKER, line("10:00:10", "task_started"), says("10:00:10", "UserMessage", "S00: build it"),
                 says("10:00:20", "AgentMessage", "starting"), item("10:00:30", "CommandExecution", command="make", exit_code=2),
                 says("10:01:00", "UserMessage", "no, keep the API"), item("10:01:10", "ContextCompaction"),
                 says("10:01:20", "AgentMessage", "done"), line("10:01:30", "task_complete"),
                 line("10:05:00", "task_started"), says("10:05:00", "UserMessage", "thanks"), line("10:05:09", "turn_aborted"))
        self.recorder().cycle()
        first, steer, last = report.prompts(self.rows("events.jsonl"), ("S00",), {"S00"})
        self.assertEqual((first["sender"], first["steer"], first["outcome"], first["failed"]), ("agent", False, "steered", [5]))
        self.assertEqual((steer["sender"], steer["steer"], steer["compacted"], steer["outcome"]), ("human or unsigned", True, True, "turn_completed"))
        self.assertEqual([r["text"] for r in steer["replies"]], ["done"])
        self.assertEqual((last["steer"], last["outcome"]), (False, "turn_aborted"))

    def test_compaction_shows_what_follows(self):
        self.log(LEAD, line("10:00:10", "task_started"), item("10:02:00", "ContextCompaction"), line("10:02:01", "task_complete"),
                 line("10:09:00", "task_started"), item("10:09:00", "UserMessage", content=[{"text": "go on"}]))
        self.log(WORKER, line("10:00:10", "task_started"), count("10:01:00", (900, 0, 1), (900, 0, 1)),
                 item("10:02:00", "ContextCompaction"), count("10:02:04", (1000, 0, 2), (100, 0, 1)),
                 item("10:02:05", "CommandExecution", command="cat goal.md", exit_code=0))
        self.recorder().cycle()
        lead, worker = report.compactions(self.rows("events.jsonl"))
        self.assertIs(lead["continued_alone"], False)
        self.assertEqual((worker["context_before"], worker["context_after"], worker["continued_alone"]), (900, 100, True))
        self.assertEqual((worker["seconds_to_first_action"], worker["first_action"]["text"]), (5, "cat goal.md"))


class ResourcesTest(Case):
    def test_ancestry_wins_over_inherited_variable(self):
        table = {1: (0, 0, "init", 0, 0), 10: (1, 0, "codex", 0, 0), 11: (10, 0, "bash", 0, 0), 20: (10, 0, "tmux: server", 0, 0),
                 21: (20, 0, "claude", 0, 0), 22: (21, 0, "python3", 0, 0), 23: (20, 0, "vim", 0, 0), 30: (1, 0, "bash", 0, 0)}

        def group(pid, variable=b"CODEX_THREAD_ID=" + LEAD.encode()):
            return resources.attribute(pid, table, {21, 50}, {LEAD: "S00"}, lambda _: b"A=1\0" + variable)
        self.assertEqual([group(p) for p in (11, 22, 23)], ["S00", "observer", "rest"])
        self.assertEqual(group(30, b"CODEX_THREAD_ID=unknown"), "codex-other")
        self.assertEqual((group(10, b""), group(30, b"")), ("codex-shared", "rest"))
        # A Codex started in a terminal still owns its commands; a detached recorder is the observation.
        table.update({40: (20, 0, "codex", 0, 0), 41: (40, 0, "bash", 0, 0), 50: (1, 0, "python3", 0, 0), 51: (50, 0, "git", 0, 0)})
        self.assertEqual([group(p) for p in (41, 40, 50, 51)], ["S00", "codex-shared", "observer", "observer"])

    @unittest.skipUnless(sys.platform.startswith("linux"), "needs /proc")
    def test_recorder_is_recognised_by_its_lock(self):
        recorder = self.recorder()
        self.assertEqual(recorder.store.owner("record")[0], os.getpid())
        recorder.store.close()
        self.assertIsNone(Store(self.root / "data").owner("record"))

    def test_unreadable_containers_alert(self):
        sampler = resources.Sampler(config.load(self.config('[resources]\ncontainers = ["db"]\ndisk_free_gb_min = 0\nmemory_available_mb_min = 0\nmemory_pressure_max = 100')), os.getpid())
        self.addCleanup(sampler.store.close)
        with mock.patch("agent_observer.resources.subprocess.run", return_value=mock.Mock(returncode=1, stdout="")):
            sample = sampler.sample()
        sampler.check(sample)
        self.assertEqual((sample["containers"], self.alerts()), (None, ["containers_unreadable"]))

    @unittest.skipUnless(sys.platform.startswith("linux"), "needs /proc")
    def test_sampling_and_disk_alert(self):
        path = self.config("[resources]\ninterval_seconds = 0.3\ndisk_free_gb_min = 1000000000")
        resources.Sampler(config.load(path), os.getpid()).run(samples=2)
        summary = report.resources(self.rows("resources.jsonl"))
        self.assertEqual(summary["samples"], 2)
        self.assertGreaterEqual(summary["groups"]["observer"]["processes_max"], 1)
        self.assertEqual(self.alerts(), ["disk"])


class CommandLineTest(Case):
    def call(self, *words):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = main(list(words))
        return code, out.getvalue(), err.getvalue()

    def test_whole_path(self):
        self.log(LEAD)
        self.log(WORKER, line("10:00:10", "task_started"), line("10:01:00", "task_complete", last_agent_message="bye"))
        path = str(self.config())
        code, out, _ = self.call("sessions", "--home", str(self.root / "codex"), "--cwd", str(self.repo), "--toml")
        self.assertEqual((code, out.count("[[sessions]]")), (0, 2))
        self.assertEqual(self.call("check", "-c", path)[0], 0)
        self.assertEqual(self.call("record", "--once", "-c", path)[0], 0)
        code, out, _ = self.call("report", "-c", path)
        self.assertEqual((code, json.loads(out)["turns"][0]["seconds"]), (0, 50))
        self.assertIn("bye", self.call("trace", "S01", "-c", path)[1])
        self.assertEqual(self.call("trace", "S09", "-c", path)[0], 1)

    def test_missing_log_is_not_a_success(self):
        self.log(LEAD)
        path = str(self.config())
        self.assertEqual(self.call("check", "-c", path)[0], 1)
        code, _, err = self.call("record", "--once", "-c", path)
        self.assertEqual(code, 1)
        self.assertIn("S01", err)
        self.assertEqual(self.alerts(), ["session_missing"])

    def test_wrong_configurations(self):
        for extra, word in {"[alerts]\ncommand = []": "unknown key", "[typo]\na = 1": "unknown section",
                            '[alerts]\ncommands = ["("]': "invalid pattern", '[alerts]\nknown_prefixes = "S00"': "list of texts",
                            '[snapshots]\npaths = "~/x"': "list of texts", '[resources]\ninterval_seconds = "5"': "positive number",
                            '[snapshots]\npaths = ["."]': "data_dir",
                            f'[[sessions]]\nname = "S02"\nthread_id = "{LEAD}"': "duplicate"}.items():
            code, _, err = self.call("check", "-c", str(self.config(extra)))
            self.assertEqual(code, 2)
            self.assertIn(word, err)
        self.assertEqual(self.call("check", "-c", str(self.root / "absent.toml"))[0], 2)

    def test_wrong_reference_or_path_is_reported(self):
        self.log(LEAD)
        self.log(WORKER)
        subprocess.run(["git", "init", "-q", str(self.repo)], check=True)
        path = str(self.config('[git]\nref = "origin/typo"\n[snapshots]\npaths = ["repo/absent"]'))
        for words in (("check",), ("record", "--once")):
            code, _, err = self.call(*words, "-c", path)
            self.assertEqual(code, 1)
            self.assertIn("origin/typo", err)
            self.assertIn("repo/absent", err)
        self.assertEqual(sorted(self.alerts()), ["path_missing", "ref_missing"])

    def test_read_only_on_observed_files(self):
        self.log(LEAD)
        self.log(WORKER, line("10:00:10", "task_started"))
        path = self.config('[snapshots]\npaths = ["repo/notes"]')
        (self.repo / "notes/a.md").write_text("x")

        def state():
            return {p: (p.stat().st_mtime_ns, p.stat().st_size) for p in self.root.rglob("*") if "data" not in p.parts}
        before = state()
        self.call("record", "--once", "-c", str(path))
        self.assertEqual({k: v for k, v in state().items() if k in before and k != self.root}, {k: v for k, v in before.items() if k != self.root})


if __name__ == "__main__":
    unittest.main()
