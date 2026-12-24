## Quick start

After updating the TypeSec submodule in `vendor/typesec`, run from the consuming project's root:

```sh
bun vendor/typesec/packages/bootstrap/bin/typesec sync
```

With the workspace dependencies installed, use `bun typesec sync` or `bun run sync`.
The original `typesec bootstrap sync` remains available for existing scripts.

Review the proposed `bunfig.toml` diff and accept the updated test exclusions, retaining any
project-specific settings. Sync asks before replacing a differing file and backs up replacements;
without an interactive prompt it keeps differing files. Sync does not move or classify tests.

### Connect the development standard

Review the proposed TypeSec blocks in `AGENTS.md` and `CLAUDE.md`. Accept the changes and check
the skill entry points in `.agents/skills/`. Resolve any skipped instructions before relying on them.
Start a new agent session and confirm that it can find `typesec-development` and follow its link.

### Generate package documentation

Run these commands from the project root. Use the path to the TypeSec executable if the project
does not install it locally.

```sh
bun typesec api docs --package @mrpc/rpc
bun typesec api docs
bun typesec api docs --check
```

The command reads the packages in `packages/tsconfig.json`. Each manifest needs a name and description.
Move any manual README content into the optional guides in `doc/` before you remove the original file.
The generator reads `quick-start.md`, `architecture.md` and `advanced-usage.md` in that order.
Start each guide with a unique level-two heading. Use level three or deeper for subsections.
Use inline Markdown links relative to the guide. The generator adjusts the paths for the README.
The API reference includes only symbols with a public import path.
Use `--check` to detect missing or outdated files without writing changes.
