# Maintaining TypeSec

These instructions apply only when changing TypeSec itself. Follow the [shared standard](rules.md) first.

## Language

- Everything committed to the TypeSec repository is in English: code, identifiers, comments, JSDoc,
  test names, documentation, commit messages and pull request descriptions.
- Conversation with the user and the local notes in `.agents/doc/` may use the user's language;
  nothing from them is committed.

## Shared configuration and upgrades

- A change to TypeSec that a consuming project has to act on gets a changelog entry in the same
  commit: what changed, how to migrate, how to check.

- Keep `@typesec/the` dependency-free.
- Keep shared skills in `.agents/skills/<name>/SKILL.md`. Sync reads the name and description from YAML
  frontmatter. The name must match the directory. Keep maintainer-only material outside this directory.
- Keep the generated root `AGENTS.md` intact. Sync skips instruction generation in TypeSec itself.
- Run `bun typesec sync` to link `.claude/skills` to `../.agents/skills` locally. Keep the link out of Git.
  Resolve skill links relative to the original `.agents/skills/<name>/SKILL.md` file.
- Update shared VS Code settings in `packages/bootstrap/src/files/.vscode/settings.json` inside
  TypeSec. `typesec sync` merges them automatically, with template values winning, recursive object
  merging and array replacement. Project-only settings survive; changed files are backed up.
- To retire a top-level setting, append its literal name to the adjacent `settings-deletions.json`.
  Keep historical entries so projects can skip releases. Dots are part of the setting name, not
  nested paths; removing a key from the template alone does not remove it from consuming projects.
- Sync accepts JSONC but drops comments when rewriting changed settings. It leaves unchanged files
  untouched and does not copy the deletion list. Except for file migrations below, other differing configuration files require
  confirmation; non-interactive sync keeps them. See the [bootstrap guide](../packages/bootstrap/README.md).
- Keep `.vscode/launch.json` project-specific; bootstrap does not distribute or delete it.
- Retire obsolete line-based configuration through `packages/bootstrap/src/bootstrap/migrations.json`.
  Keep historical entries, specify exact obsolete lines and the format's full-line comment prefix.
  Sync matches whole lines with normalized whitespace, preserves custom instructions and backs up
  changes automatically. A file is deleted only after removing a matching line leaves no instructions.
  Do not use this mechanism for formats where whitespace normalization changes meaning; use the
  dedicated VS Code merger for settings. Do not add a migration for a file still shipped by templates.
