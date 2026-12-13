## Add a focused GitHub Actions quality workflow

```yaml
date: "2026-12-13"
contributor: "Y4NN777"
tool_or_model: "Copilot SDK in VS Code; model not recorded"
purpose: "Add a small, reproducible CI quality gate for Tak, following useful workflow conventions from 226OS without adopting its Go- and project-specific automation."
repository_or_source_context: "Tak on a task branch based on develop; compared the current Tak workflow and package scripts with the 226OS quality workflow."
files_or_sections_affected:
  - ".github/workflows/quality.yml"
  - "package.json"
  - "README.md"
  - "PROGRESS.md"
  - "docs/ai-usage/2026-12-13-quality-ci.md"
third_party_sources_consulted:
  - "https://github.com/Y4NN777/226os/blob/develop/.github/workflows/quality.yml"
license_review: "Adapted workflow practices and pinned action references; no workflow file was copied. No independent legal review is claimed."
human_reviewers: []
closure: ""
tests_or_evidence:
  - "npm run quality: PASS on Node.js v24.22.2 and npm 11.19.1"
  - "Typecheck: PASS"
  - "Vitest: PASS; 3 test files and 8 tests"
  - "Build: PASS"
  - "npm pack --dry-run: PASS; 33 package files"
  - "GitHub Actions run: NOT RUN; workflow is not yet pushed"
open_risks:
  - "The Vercel deployment check is managed by an external Vercel integration; repository webhook access returned HTTP 403, so it remains connected."
```
