#!/usr/bin/env bash
set -euo pipefail
project=$(mktemp -d)
trap 'rm -rf -- "$project"' EXIT
printf '{"private":true}\n' > "$project/package.json"
archive=$(npm pack --silent --pack-destination "$project")
cd "$project"
npm install --prefix "$project" --no-audit --no-fund "$project/$archive"
tk="$project/node_modules/.bin/tk"
"$tk" --help | grep 'tk hosts'
"$tk" hosts | node --input-type=module -e '
  import assert from "node:assert/strict";
  import { readFileSync } from "node:fs";
  const reports = JSON.parse(readFileSync(0, "utf8"));
  assert(reports.some(host => host.id === "manual"));
'
if "$tk" invalid 2>error; then
  echo "Invalid command unexpectedly succeeded" >&2
  exit 1
fi
grep 'Unknown command' error
