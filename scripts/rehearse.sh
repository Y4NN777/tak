#!/usr/bin/env bash
# Run only on a trusted clean checkout. Never push the rehearsal repository.
set -euo pipefail
umask 077
base=$(git rev-parse --verify refs/remotes/origin/main)
head=$(git rev-parse HEAD)
test "$base" = "$head" || { echo "Fetch and check out the exact origin/main revision" >&2; exit 1; }
test -z "$(git status --porcelain --untracked-files=all)" || { echo "Use a clean checkout" >&2; exit 1; }
if [[ $# == 1 && $1 == --check-source ]]; then echo "$head"; exit 0; fi
test "$#" = 0 || { echo "Unexpected rehearsal argument" >&2; exit 1; }
name=$(git config user.name)
email=$(git config user.email)
out=$(mktemp -d)
echo "Rehearsal: $out"
if previous=$(git describe --tags --match 'v[0-9]*' --abbrev=0 "$head" 2>/dev/null); then
  git log --oneline "$previous..$head" >"$out/commits"
  git diff --stat "$previous" "$head" >"$out/changes"
else
  git log --oneline "$head" >"$out/commits"
  git ls-tree -r --name-only "$head" >"$out/changes"
fi
git clone --quiet --no-local --no-checkout . "$out/source"
cd "$out/source"
git remote remove origin
git switch --quiet --detach "$head"
revision=$(git rev-parse HEAD)
test "$revision" = "$head"
tag=$(node --input-type=module -e 'import {version} from "./scripts/artifacts.mjs";console.log("v"+version)')
git -c user.name="$name" -c user.email="$email" tag -a "$tag" -m "Local rehearsal $revision"
test "$(git rev-parse "$tag^{commit}")" = "$revision"
npm ci
npm run quality
bash scripts/diagrams.sh
mkdir "$out/draft"
npm run build:kit -- "$out/draft/tak.zip"
kit=$(sha256sum < "$out/draft/tak.zip")
unzip -q "$out/draft/tak.zip" -d "$out"
(cd "$out/tak" && sha256sum -c SHA256SUMS)
node -e 'require("node:assert/strict").equal(require(process.argv[1]).revision,process.argv[2])' "$out/tak/core/release.json" "$revision"
npm run verify:artifacts -- "$out/tak/core"
test -z "$(git status --porcelain)"
node scripts/draft.mjs prepare "$out/draft" "$revision" "${kit%% *}"
