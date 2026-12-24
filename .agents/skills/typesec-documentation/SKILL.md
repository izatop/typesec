---
name: typesec-documentation
description: Write or audit package guides in TypeSec and consuming projects and manifest descriptions. Generate and verify package README files with typesec api docs. Use the shared style for Markdown and JSDoc.
---

# TypeSec documentation

## Write for the reader

Use the project language. TypeSec itself uses English. Use ASD-STE100 as a 70–90% style target for English technical prose. Do not report a compliance
score. Technical accuracy takes priority. Preserve exact identifiers, commands, literal values,
units and error messages.

- Use short sentences, active voice and explicit subjects. Express one idea per sentence.
- Use one term per concept. Avoid idioms and ambiguous pronouns.
- Give one instruction per step. State the condition, action and observable result.
- Keep causal links and operation order in explanations. Include exceptions that change behavior.
- Check claims against the public entry points, implementation and tests. Distinguish fixtures
  from public APIs. Run safe examples when practical.

## Choose the source

Apply the [package documentation rules](../../rules/public-api.md#package-documentation).

For an audit, report gaps without editing. For changes, edit the source of each fact.

| Source                                     | Content                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| `package.json`                             | Use the existing package name. Write a concise description of its purpose.     |
| `doc/quick-start.md`                       | Show a minimal example, its prerequisites and expected result.                 |
| `doc/architecture.md`                      | Explain concepts, component responsibilities and limits.                       |
| `doc/advanced-usage.md`                    | Explain a complete scenario that combines several calls.                       |
| [TypeSec JSDoc](../typesec-jsdoc/SKILL.md) | Document each symbol and its signatures, behavior, examples and related calls. |

All three guides are optional. Start each with a unique plain-text `##` heading. Use `###` or
deeper for subsections. Use inline Markdown links relative to the guide. Keep code in fenced
blocks. Do not copy the API reference into a guide.

## Generate and verify

Run from the target project root. Confirm that `packages/tsconfig.json` lists the intended package and check its public exports. Keep manual documentation intact unless migration is requested. Use `bun vendor/typesec/packages/bootstrap/bin/typesec`
instead of `bun typesec` if the executable is in a submodule. Pass `api --root vendor/typesec docs`
to target that checkout explicitly.

```sh
bun typesec api packages
bun typesec api docs --package @mrpc/rpc
bun typesec api docs --package @mrpc/rpc --check
bun typesec api docs --check
```

Replace `@mrpc/rpc` with the package name. Use the full name for ambiguous names. Omit
`--package` to regenerate all packages in `packages/tsconfig.json`. Each package needs a
name and description. Only symbols with a public import path enter the reference.

Never edit generated README files directly. During migration, transfer the manual content
to its sources before removing the old README. Review the diff, links and examples.
Include generated README files with the source changes. Check mode reports stale files
without writing them.
