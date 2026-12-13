# Git workflow

Tak work is developed on a dedicated task branch. The current implementation branch is `tak-clean-start`; future branches should start from the project’s current `main` unless the task explicitly targets another base. Do not push directly to `main`.

## Commits

- Make a separate, meaningful commit for each coherent change. Use a short imperative subject and include the story ID when a change implements a story.
- Keep commits small enough to review. Do not combine unrelated stories or collapse a sequence of independently verifiable changes into one catch-all commit.
- Inspect `git status` and the staged diff before committing. Stage only paths belonging to the current change; leave unrelated or pre-existing work untouched.
- Preserve existing commits. Do not amend or rewrite published history unless the project owner explicitly requests it.
- Use the configured human Git identity. Do not add AI `Co-authored-by` trailers; record material AI assistance under [AI_USAGE.md](../AI_USAGE.md).

## Pull requests

Keep each pull request scoped to one story or a tightly coupled documentation correction. Link the relevant story and acceptance IDs, state what changed, and report tests and checks with their actual results. Do not claim acceptance from a review, fixture, model assertion or unexecuted check.
