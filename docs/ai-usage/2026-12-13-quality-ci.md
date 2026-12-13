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
  - "First GitHub Actions run on Node.js 22.12.0: FAIL; Vitest worker for tests/database.test.ts exited with SIGSEGV"
  - "GitHub Actions run on Node.js v24.22.3 and npm 11.19.1: PASS; npm ci, 3 test files / 8 tests, build, and 33-file package dry-run"
open_risks:
  - "The package engine range starts at Node.js 22.12.0, but its SQLite test worker crashed under that exact version in GitHub Actions; minimum-runtime compatibility remains unverified."
  - "A Vercel deployment status appeared on PR #4, but the repository has no tracked Vercel workflow/config and GitHub webhook listing returned HTTP 403; external disconnection could not be verified or performed."
```
