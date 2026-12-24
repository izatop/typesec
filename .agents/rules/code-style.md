# Code style

- Enclose every `for`, `for…in`, `for…of` and `for await…of` loop body in braces, even for a single statement.
- Separate logical blocks with blank lines; keep arrange, act and assert visibly distinct in tests.
  Consecutive single-line statements of one block stay together: a blank line marks a change of
  purpose, not every statement. Measuring `before`, calling the function and measuring `after` is one
  block; the `expect` calls that follow are the next one.
- After an expanded multiline statement, such as a call with callbacks or an object/array literal,
  leave a blank line before the next statement, even when both belong to the same logical phase.
  For example, separate `const pending = promise.then(...)` from `this.#pending.add(pending)`.
- Do not insert blank lines between adjacent closing delimiters or before `else`, `catch` or `finally`.
- A comment line inside a block starts a new logical block: put a blank line before it, unless it is
  the first line of the block or follows another comment line.
- Check these boundaries during independent style review. A passing formatter check does not replace
  this check: the formatter preserves blank lines but does not establish every logical boundary.
- A class member that must stay readable but out of enumeration and printing is a private `#field`
  with a public getter. Do not reach for `Object.defineProperty`, `declare` fields or other
  property-descriptor tricks on class members.

## Imports

- Let `bun fmt` sort imports. VS Code removes unused imports on explicit save; keep its
  `source.sortImports` and `source.organizeImports` actions disabled so it does not reorder them too.

- Sources are `.mts` and import each other through `.mjs` specifiers: `import {fn} from "./fn.mjs"`.
- Import helpers from their subpath, not the package root: `@typesec/the/fn`, `@typesec/the/assert`,
  `@typesec/the/object`. `typesec api show <name>` prints the specifier to use.
- Check the project and `@typesec/the` before adding a utility dependency. Explain any missing capability.
- Use `assert` from `@typesec/the/assert`, not `node:assert` — it is runtime-neutral.

## Shared editor and formatter configuration

- Keep indentation, line width and line endings in `.editorconfig`; `[fmt]` in `bunfig.toml`
  owns the other formatter options. Explicit `[fmt]` values override EditorConfig, so do not
  duplicate its settings there. Tailwind formatting options belong to projects that need them.
- Use `bun fmt --stdin-filepath ${file}` for the custom VS Code formatter. Do not add a `fmt`
  package script: it shadows Bun's built-in formatter. Use `bun fmt --doctor` to inspect discovery.
- Run `typesec sync` to receive shared settings. Keep project-specific launch configurations local to the project.
  Review proposed changes and check the [bootstrap guide](../../packages/bootstrap/README.md) for automatic migrations.
