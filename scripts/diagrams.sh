#!/usr/bin/env bash
# Render outside the checkout. Use a locally installed Chrome with its sandbox enabled.
set -euo pipefail
out=$(mktemp -d)
echo "Diagram output: $out"
tools="${TAK_DIAGRAM_TOOLS:-$out/tools}"
if [[ -z ${TAK_DIAGRAM_TOOLS:-} ]]; then
  PUPPETEER_SKIP_DOWNLOAD=true npm install --prefix "$tools" --no-audit --no-fund --save-exact \
    likec4@1.62.0 @mermaid-js/mermaid-cli@12.2.0
fi
bin="$tools/node_modules/.bin"
test "$("$bin/likec4" --version)" = 1.62.0
test "$("$bin/mmdc" --version)" = 12.2.0
"$bin/likec4" validate docs/architecture
"$bin/likec4" build docs/architecture -o "$out/site"
export PUPPETEER_EXECUTABLE_PATH="${PUPPETEER_EXECUTABLE_PATH:-$(command -v google-chrome)}"
for f in docs/{DESIGN,ARCHITECTURE}.md; do
  "$bin/mmdc" -i "$f" -o "$out/$(basename "$f")" -e svg
  test "$(find "$out" -name "$(basename "$f" .md)-*.svg" | wc -l)" = "$(grep -c '^```mermaid' "$f")"
done
