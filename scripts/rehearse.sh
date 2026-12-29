#!/usr/bin/env bash
# Run only on a trusted clean checkout. Never push the rehearsal repository.
set -euo pipefail
umask 077
base=$(git rev-parse --verify refs/remotes/origin/main)
head=$(git rev-parse HEAD)
git rev-list --left-right --count "$base...$head"
git merge-base --is-ancestor "$base" "$head" || { echo "Reconcile main before promotion" >&2; exit 1; }
test "$base" != "$head"
test -z "$(git status --porcelain)"
name=$(git config user.name)
email=$(git config user.email)
out=$(mktemp -d)
echo "Rehearsal: $out"
git log --left-right --oneline "$base...$head" >"$out/commits"
git diff --stat "$base" "$head" >"$out/changes"
git clone --quiet --no-local --no-checkout . "$out/source"
cd "$out/source"
git remote remove origin
git switch --quiet --detach "$base"
git -c user.name="$name" -c user.email="$email" merge --no-ff "$head" -m "Rehearse develop into main"
git diff --exit-code "$head" HEAD
revision=$(git rev-parse HEAD)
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
