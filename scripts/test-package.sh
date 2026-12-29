#!/usr/bin/env bash
set -euo pipefail
project=$(mktemp -d)
trap 'rm -rf -- "$project"' EXIT
printf '{"private":true}\n' > "$project/package.json"
archive=$(npm pack --silent --pack-destination "$project")
tar -tzf "$project/$archive" | node scripts/check-package.mjs
cd "$project"
npm install --prefix "$project" --no-audit --no-fund "$project/$archive"
tk="$project/node_modules/.bin/tk"
"$tk" --help | grep 'tk hosts'
"$tk" hosts | node --input-type=module -e '
  import assert from "node:assert/strict";
  import { readFileSync } from "node:fs";
  const reports = JSON.parse(readFileSync(0, "utf8"));
  assert(reports.some(host => host.id === "manual"));
  assert(reports.some(host => host.id === "codex"));
'
if "$tk" invalid 2>error; then
  echo "Invalid command unexpectedly succeeded" >&2
  exit 1
fi
grep 'Unknown command' error
export TAK_HOME="$project/data"
TAK_CLAUDE_BIN="$project/nonexistent" "$tk" doctor >doctor.json
node -e '
  const assert = require("node:assert/strict");
  const report = require("./doctor.json");
  assert.equal(report.storage, "ready");
  assert.equal(report.continuation, "manual");
  assert.equal(report.inference, "not-run");
'
mkdir trial
fixture=node_modules/tak/fixtures/expiry
cp "$fixture/auth.ts" "$fixture/goal.json" trial/
for file in boundary contract; do cp "$fixture/$file.test.ts.in" "trial/$file.test.ts"; done
(
  cd trial
  trial_id=$(printf 'Expiry' | "$tk" mission create | node -p 'JSON.parse(require("fs").readFileSync(0)).id')
  "$tk" mission propose "$trial_id" 1 <goal.json
  "$tk" mission restart "$trial_id" new | grep '"mode": "blocked"'
  "$tk" mission checkpoints "$trial_id" | grep -Fx '[]'
)
created=$(printf '%s' 'Fix authentication' | "$tk" mission create)
id=$(node -p 'JSON.parse(process.argv[1]).id' "$created")
printf '%s' '{"result":"Fix auth","criteria":[{"condition":"regression passes","method":"npm test"}]}' |
  "$tk" mission propose "$id" 1
"$tk" mission inspect "$id" | grep 'Fix authentication'
"$tk" mission status "$id" | grep 'awaiting-confirmation'
if printf 'yes\n' | "$tk" mission confirm "$id" 2 2>error; then
  echo "Piped confirmation accepted" >&2
  exit 1
fi
grep 'INTERACTIVE' error
printf '%s' '{"origin":"prompt","content":"Preserve the API in this project"}' |
  "$tk" mission capture "$id" 2
sourceId=$("$tk" mission inspect "$id" | node -p 'JSON.parse(require("fs").readFileSync(0)).sources[0].id')
"$tk" mission discover "$id" 3 "$sourceId"
decision=$("$tk" mission inspect "$id" | node -p 'JSON.parse(require("fs").readFileSync(0)).candidates[0].id')
for operation in decide revoke; do
  if "$tk" mission "$operation" "$id" 4 "$decision" </dev/null 2>error; then exit 1; fi
  grep 'INTERACTIVE' error
done
if "$tk" mission forget "$id" 4 "$sourceId" </dev/null 2>error; then exit 1; fi
grep 'INTERACTIVE' error
if "$tk" ipc serve --socket "$project/test.sock" --mission "$id" </dev/null 2>error; then exit 1; fi
grep 'INTERACTIVE' error
test ! -e "$project/test.sock.grant"
