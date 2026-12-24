# Dependencies and API lookup

## Search the API before writing anything

TypeSec carries a large utility surface. Look for what exists before adding a helper, a type, or a
dependency:

```sh
bun <typesec>/packages/bootstrap/bin/typesec api search <keywords>   # names, descriptions, signatures
bun <typesec>/packages/bootstrap/bin/typesec api show <name>         # one symbol in full
bun <typesec>/packages/bootstrap/bin/typesec api packages            # what each package is for
```

Without `--root` the command indexes the project around the working directory: the nearest
directory at or above it with a `packages/tsconfig.json` listing the packages as project references,
each with an `exports` map and `.mts` or `.tsx` sources under `src/`. Nothing about the index is
TypeSec-specific. Inside the TypeSec checkout that project is TypeSec. A consuming project of the
same shape gets its own packages, so there TypeSec's API takes `--root <typesec>`, which is what the
`typesec:api` script added by `typesec sync` runs:

```sh
bun run typesec:api search <keywords>                                 # what TypeSec provides
bun <typesec>/packages/bootstrap/bin/typesec api search <keywords>    # what the project provides
```

Only when no such project surrounds the working directory does the command fall back to the checkout
the binary belongs to. TypeSec is not published to npm, so the short `typesec` binary resolves only
where `@typesec/bootstrap` is a dependency of the project, which sync adds; running the binary by
path always works.

Every keyword has to match. Narrow with `--package`, `--kind function|type|class|const`,
`--category`, `--limit`; add `--json` or `--yaml` to parse the result.

Search first for anything that sounds generic: grouping a list, comparing strings, parsing a TTL,
shifting a date, reading environment variables, guarding a type, waiting on a signal. Reimplementing
one of these is the most common mistake in a TypeSec codebase.

## Vendored submodules

- Every check covers the repository's own code and nothing else: tests, formatting and lint, during
  development and in CI/CD. A submodule changes independently of the project and has a pipeline of
  its own, which is where its code is checked. Depending on the project it can bring thousands of
  files; running tests and lint over them on every change slows the development loop and adds CI/CD
  overhead that grows with each submodule, and it finds nothing the project can fix.
- That is why submodules are isolated in `vendor/` at the project root, and why the shared
  configuration leaves the root `vendor/` out of `bun test`, `bun fmt` and oxlint (`bunfig.toml`,
  `.oxlintrc.json`). Keep it that way: do not add a submodule outside `vendor/`, and do not point a
  check, a script or a CI job at `vendor/`.
- Use `vendor/typesec` by default. Other direct children of `vendor/` are supported:
  `typesec sync` refuses to run from a checkout outside `vendor/`.
- `typesec sync` lists `vendor/*/packages/**` in `workspaces`, so the packages of every
  submodule, at any depth under its `packages/`, resolve as workspace packages of the project.
  Every directory there that holds a `package.json` counts as one. Their `catalog:` dependencies resolve
  against the project's catalog, which therefore has to carry the entries they name.
- The patterns are anchored to the root on purpose. A directory named `vendor` deeper in the tree is
  the project's own code and is checked like any other. Do not widen them to `**/vendor/**`.

## Package cache

- Installs use Bun's global virtual store, so `node_modules` links into Bun's cache directory.
- Do not run `bun pm cache rm`: it empties the store and breaks `node_modules` in every project on
  the machine. To refresh a package use `bun update <pkg>` or `bun add <pkg> --force`; to free disk
  space use `bun pm cache prune`. If the cache really has to be cleared, ask the user first.

## Updating TypeSec

- After updating the TypeSec submodule, read the new entries of `<typesec>/.agents/CHANGELOG.md` and
  apply their migrations. Run `typesec sync` first; it covers most of them.
