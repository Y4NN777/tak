# AI use and provenance

AI output is an untrusted proposal. The human contributor remains responsible for requirements, architecture, security, tests, licensing and release claims. AI assistance is not evidence that a command, review, test or verification step occurred.

Do not submit secrets, credentials, private user data, private transcripts or confidential external material to an AI system. Do not place such material in AI-use records.

## Material AI-assisted contributions

For each material AI-assisted contribution, add one record at `docs/ai-usage/YYYY-MM-DD-short-slug.md`. Do not append contribution records to this policy file: separate records avoid shared-file conflicts and preserve per-change provenance. Record the actual tools/models used, purpose, repository context, affected files, third-party sources, license review, observed tests/evidence and remaining risks. State `NOT RUN` where a relevant check was not executed.

Use this YAML shape in each record:

```yaml
date: "YYYY-MM-DD"
contributor: ""
tool_or_model: ""
purpose: ""
repository_or_source_context: ""
files_or_sections_affected: []
third_party_sources_consulted: []
license_review: ""
human_reviewers: []
closure: ""
tests_or_evidence: []
open_risks: []
```

The contributor must not claim owner review or close their own record. An empty `closure` means the record remains open until the project owner records a review decision. A license statement is not proof of originality or independent legal review.

Current records are browseable in [`docs/ai-usage/`](docs/ai-usage/). Do not create a separate implementation specification, roadmap, AI index or per-story status document; [docs/SPEC.md](docs/SPEC.md) is the sole spec, [TODO.md](TODO.md) is the live queue, [PROGRESS.md](PROGRESS.md) is the evidence log, and dated records hold AI provenance.
