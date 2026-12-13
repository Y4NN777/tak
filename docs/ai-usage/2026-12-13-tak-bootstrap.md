## Tak clean start and IL-01 bootstrap

```yaml
date: "2026-12-13"
contributor: "Y4NN777"
tool_or_model: "Copilot SDK in VS Code; model not recorded"
purpose: "Replace the legacy prompt-conversion application with the Tak baseline and implement the IL-01 bootstrap, including the local package, SQLite migration harness, host capability reporting, manual/fake adapters, Unix IPC and opt-in Claude Code probe."
repository_or_source_context: "Tak documentation baseline and existing repository on branch tak-clean-start"
files_or_sections_affected:
  - "legacy prompt-conversion app, browser export and web configuration (removed)"
  - "AGENTS.md"
  - "README.md"
  - "docs/PROBLEM.md"
  - "docs/SPEC.md"
  - "docs/DESIGN.md"
  - "docs/ARCHITECTURE.md"
  - "docs/architecture/*.c4"
  - "TODO.md"
  - "PROGRESS.md"
  - "REVIEW.md"
  - "package.json"
  - "package-lock.json"
  - "tsconfig.json"
  - "migrations/001_initial.sql"
  - "src/**"
  - "tests/**"
  - ".gitignore"
third_party_sources_consulted:
  - "https://code.claude.com/docs/en/cli-reference"
license_review: "PENDING: no separate dependency-license inventory is retained; no independent license verification is claimed"
human_reviewers: []
closure: ""
tests_or_evidence:
  - "npm ci: PASS; 0 vulnerabilities"
  - "npm run check: PASS; typecheck and 3 test files / 8 tests"
  - "npm run build: PASS"
  - "npm pack --dry-run: PASS"
  - "type -a tk: no executable found; no global installation performed"
  - "command -v claude: no executable found"
  - "tk host probe claude --live: BLOCKED with exit 1 before a model request because Claude Code was unavailable"
open_risks:
  - "IL-01/I1 and real automatic continuation remain open pending an actual supported host probe"
  - "Dependency license evidence has not been independently verified"
  - "Mermaid and LikeC4 models have not been compiled"
```
