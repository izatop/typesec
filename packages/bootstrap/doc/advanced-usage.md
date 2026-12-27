## Advanced usage

### Agent instructions

In consuming projects, sync links to the [shared rules](../../../.agents/rules.md) in the selected
`vendor/<directory>` checkout. The task table points to the rules and skills for each area.
Read only the relevant topics. For example, a change to the Docker context needs the
[Docker rules](../../../.agents/rules/docker.md). The topic files stay in the submodule.

The rules take precedence over TypeSec skills, which take precedence
over local conventions. Report conflicts. Keep project-specific instructions outside the
`<!-- typesec:start -->` and `<!-- typesec:end -->` lines.

Sync appends a block to each root instruction file or updates the existing block. It uses a Markdown
link in `AGENTS.md` and an import in `CLAUDE.md`. If you previously connected the rules manually,
review and remove redundant references after accepting the block.

The shared rules select Bun for workspace commands. See the [Bun rules](../../../.agents/rules/bun.md)
for TypeSec unit startup, built-in APIs, builds and checks. Keep the checkout initialized so the links resolve.

Sync reads each `.agents/skills/<name>/SKILL.md` in the submodule. By default, it creates short entry points
in `.agents/skills/<name>/SKILL.md` for Codex and `.claude/skills/<name>/SKILL.md` for Claude Code.
Each entry contains the name, description and relative links to the rules index and the full skill.
Both agents can discover skills locally and read the detailed instructions from the pinned checkout.
Only the rules index uses an `@` import in `CLAUDE.md`.

Keep local skills under different names. Updating the submodule updates the linked content.
Run sync to discover new skills and refresh metadata. Other agents can follow the task links in the
rules index if they read the root instructions.

Missing files are created automatically. Existing files require approval of a diff. Sync backs up accepted
changes under `.backup/<time>/`. A non-interactive run keeps differing files. Sync skips writes through
symbolic links and skips ambiguous markers. If the summary lists skipped instructions, review those paths
and rerun interactively.
A second run with unchanged inputs leaves current files untouched.

### Claude skills link

In TypeSec itself, `bun typesec sync` creates the local symbolic link `.claude/skills` → `../.agents/skills`.
The link stays out of Git. Both agents use the original skills. The root instruction files stay unchanged.

Sync accepts an existing link silently only if its target is exactly `../.agents/skills`.
In a consuming project with this link, sync writes the shared entries once under `.agents/skills`.
Any other link, including an absolute path to the same directory, produces a warning.
Sync keeps the link and skips writes through it.
In TypeSec itself, sync also warns and keeps a file or directory that occupies the link path.

### Unit command

Sync adds `@unit/cli` to `dependencies` and creates the relative link `cli` → `vendor/<directory>/cli`.
Run a unit from the project root with `bun cli/unit @app/web`. See the [command guide](../../unit/cli/doc/quick-start.md).
Commit the link. The template `.dockerignore` permits the link and its files in the Docker context.

If `cli` is a directory, a file or a link to another path, sync keeps it and shows a warning.
If the project has `@unit/cli` in `devDependencies`, sync moves it to `dependencies`. A production install needs it.
In TypeSec itself, `cli` is the original directory and sync does not create a link.

### VS Code settings

Sync automatically merges `src/files/.vscode/settings.json` into the project's `.vscode/settings.json`.
Objects are merged recursively; template values and arrays replace matching project values.
Project settings absent from the template are preserved. The adjacent `settings-deletions.json`
contains an array of literal top-level setting names to remove after merging, for example
`["typescript.tsdk"]`. Dots in setting names are not path separators. Keep historical deletions
in this list so projects can skip releases. This migration file is not copied to the project.

Changed settings are backed up under `.backup/<time>/.vscode/settings.json` without prompting.
JSONC comments and trailing commas are accepted; changed files are written as JSON without comments.
If the merged values are unchanged, the original file is left untouched.

Debug configurations in `.vscode/launch.json` belong to each project and are not shipped by bootstrap.
Existing launch configurations are left untouched.

### Obsolete file instructions

`src/bootstrap/migrations.json` lists files and obsolete lines to remove during sync, separately
from the templates. These migrations run automatically, including without a terminal. The first
migration removes TypeSec's old Yarn rules from `.gitattributes`.

Each entry names a project-relative `file`, `removeLines`, and the file format's `commentPrefix`.
Matching ignores leading/trailing whitespace and runs of spaces or tabs; it otherwise requires
the whole line to match. Keep entries for older releases. Use this mechanism only for line-based
formats where this whitespace normalization is safe, not structured JSON settings.

Unmatched lines retain their original bytes and line endings. If at least one obsolete line was
removed and only blank lines or full-line comments remain, sync deletes the file. Files with no
matching lines, missing files and symbolic links are left alone. Original files are backed up under
`.backup/<time>/` before editing or deletion; an existing backup is never overwritten by a migration.
Repeating sync is a no-op for already migrated files. Migration metadata is not copied to projects.

### Formatting

`bun fmt` reads indentation, line width and line endings from `.editorconfig`. Keep these shared
editor defaults there; `bunfig.toml` controls code formatting and enables import and package.json
sorting. Options explicitly set in `[fmt]` override `.editorconfig`.

The VS Code formatter passes `--stdin-filepath`, so Bun applies the same file-specific settings
as the CLI. Use `bun fmt --doctor` to inspect configuration discovery and `bun fmt --check` to
check formatting without writing. Import sorting can produce a broad diff on first adoption.
VS Code removes unused imports on explicit save, but its sort and organize import actions are
disabled so that Bun alone controls import ordering.

### Tests

Use the [testing skill](../../../.agents/skills/typesec-testing/SKILL.md) to classify and place each case.
For `src/client.mts`, put primary unit tests in `src/client.test.mts` and additional isolated suites in
`src/test/client/Retry.unit.test.mts`. Mocked requests are unit tests. Real services, including a local
HTTP server, require integration suites such as `src/test/client/HttpRequest.integration.test.mts`.
Sync does not move tests. Follow the [migration steps](../../../.agents/CHANGELOG.md#2026-12-23--integration-test-location)
when updating an older project.

The template excludes `vendor/**` and `**/*.integration.test.*`, so `bun test`, `test:watch` and
`test:coverage` select unit tests. There is no separate `test:unit` script.

```sh
bun run test:integration                      # integration only
bun test --path-ignore-patterns 'vendor/**'                   # full suite
```

The CLI option replaces the entire configured ignore list; every override must retain `vendor/**`.
Files stay sequential; use `test.concurrent()` only for explicitly isolated independent cases.
