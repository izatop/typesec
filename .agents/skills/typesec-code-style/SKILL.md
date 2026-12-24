---
name: typesec-code-style
description: Use when writing, formatting or reviewing TypeScript and Bun tests for TypeSec conventions, especially logical spacing, imports and class members.
---

# Review TypeSec code style

Apply the [style and import rules](../../rules/code-style.md) to changed lines.

1. Check `.mts` sources, relative `.mjs` specifiers and public subpaths. Use `api show` to verify imports.
2. Use braces on all for loops. Keep statements with one purpose together. Separate logical phases,
   block comments and the statement after a multiline expression with a blank line. Keep closing delimiters together.
3. Use a private field and a getter for readable state that must stay out of enumeration.
   Prefix unused disposal bindings with an underscore.
4. Run `bun fmt <changed files>`. Review the diff for logical boundaries the formatter cannot infer.

```ts
import {ttl} from "@typesec/the/ttl";

const delays: number[] = [];

for (const value of ["1s", "2s"] as const) {
    delays.push(ttl.parse(value));
}

const total = delays.reduce((sum, delay) => sum + delay, 0);
```

The loop collects durations. The reduction starts a separate calculation and returns 3000.
In tests, separate setup, action and assertions. Avoid blank lines between related assertions.
Run `bun fmt --check <changed files>` and verify types after formatting.
