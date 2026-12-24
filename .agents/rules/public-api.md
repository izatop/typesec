# Public API and documentation

## Adding to a package's public API

- Re-export the new symbol from the package entry point. A symbol its own module exports but no
  entry re-exports is unreachable; `typesec api search --json` reports it with `"import": null`.
- Every type that appears in a public signature must itself be exported, so a caller can write the
  type down and not only obtain it through inference.
- Document it with a JSDoc block: one sentence on what it does and when to use it, plus
  `@category <slug>`. Optionally `@example`, `@see`, `@deprecated <reason>`.
  Follow the [TypeSec JSDoc skill](../skills/typesec-jsdoc/SKILL.md) to write and verify the indexed documentation.
- Never rename a published symbol in place. Add the corrected name and keep the old one as a
  deprecated alias.
- `typesec api search --undocumented` must stay empty.

## Package documentation

Follow the [TypeSec documentation skill](../skills/typesec-documentation/SKILL.md) for package guides and generated README files.
Edit the manifest, guides or JSDoc. For generated documentation, regenerate affected packages with
`bun typesec api docs --package <name>` and run `bun typesec api docs --check` in the target project.
