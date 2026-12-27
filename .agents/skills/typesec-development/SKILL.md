---
name: typesec-development
description: Use when implementing or reviewing a TypeSec project change, choosing a package, adding a dependency or looking for an existing utility.
---

# Develop with TypeSec

Read the [standard](../../rules.md) first. Resolve conflicts in favor of TypeSec and report them.
Use [Bun](../../rules/bun.md) for workspace commands and check built-in APIs before adding tooling.
Identify the changed behavior, its owner and a check that would detect a regression.

## Find an existing solution

1. Search the project code and tests. In an indexed project, run `bun typesec api --root . packages` and
   `bun typesec api --root . search <term>`. Verify the target has `packages/tsconfig.json`.
2. In a consuming project, use the following commands to search the pinned framework.

    ```sh
    bun run typesec:api packages
    bun run typesec:api search ttl
    bun run typesec:api show ttl.parse --json
    ```

    In TypeSec itself replace `bun run typesec:api` with `bun packages/bootstrap/bin/typesec api`.
    If the script is missing, use the [explicit checkout path](../../rules/dependencies.md#search-the-api-before-writing-anything).

3. Check the public import, units, failure modes and relevant tests. Ignore results with a null import.
   For example, `import {ttl} from "@typesec/the/ttl"` gives `ttl.parse("2h")` in milliseconds (7200000).
4. Reuse or compose matching operations. Before adding a utility or dependency, explain the missing capability
   and check the dependency belongs to the package using it.

## Choose by responsibility

- Use `@typesec/the` subpaths for guards, types, collections and time. Use `@typesec/the/assert` for invariants.
- Validate external data with Zod. Use [pipe](../typesec-pipe/SKILL.md) for typed steps and transitions.
- Use [runtime](../typesec-runtime/SKILL.md) for task ownership and `@typesec/tracer` for tagged diagnostics.
  Use `@typesec/resource` for shared connections and clients that must close with the runtime or a task.
- Use [MRPC](../typesec-mrpc/SKILL.md) for remote contracts (`@mrpc/rpc`), React hooks (`@mrpc/react`)
  and HTTP endpoints (`@mrpc/unit`). For large contract trees, follow the
  [namespace guidance](../typesec-mrpc/SKILL.md#organize-the-domain-first).
- Use [units](../typesec-unit/SKILL.md) for runnable parts of an application: HTTP APIs (`@unit/web`), sites (`@unit/site`),
  custom units (`@typesec/unit`) and the command `cli/unit` (`@unit/cli`). These APIs are in development.
  Check the pinned exports and migration notes before you use them.

Review only the affected areas and update their public documentation.
Run the [completion checks](../../rules/workflow.md#verify-before-reporting-done) and report remaining gaps.
