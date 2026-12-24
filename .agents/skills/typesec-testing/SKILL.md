---
name: typesec-testing
description: Separate Bun unit and integration tests in TypeSec projects. Use when adding, moving, running or reviewing tests, including type tests. Keep primary unit tests beside the source and real-service tests in test/Module/Case.integration.test.mts.
---

# Separate unit and integration tests

## Classify each case before choosing a file

- **Unit** — the case runs without a real service. Mocked fetch, an in-memory protocol and isolated
  temporary files qualify. Test parsing, validation and business decisions here.
- **Integration** — the case uses a real service such as PostgreSQL, Redis, S3 or HTTP.
  Starting a local HTTP server counts even when it returns fixed data.
- **Mixed suite** — keep it in integration until you extract the independent cases. Check setup hooks
  and shared fixtures for hidden service dependencies. Move service setup with the integration cases.

## Place the suite

For a source file at `src/client.mts`, use these paths relative to the package root.

| Suite           | File                                               | Example                                 |
| --------------- | -------------------------------------------------- | --------------------------------------- |
| Primary unit    | `src/client.test.mts`                              | Decode a response using a mock          |
| Additional unit | `src/test/client/Retry.unit.test.mts`              | Retry a failed request with fake timers |
| Integration     | `src/test/client/HttpRequest.integration.test.mts` | Send a request to a local HTTP server   |

Preserve the source module's case. Name the behavior in PascalCase. Avoid generic names such as
`Behavior`. Keep shared fixtures in `test/`. Use `.tsx` for JSX. Import the source through
`./client.mjs` beside the module and `../../client.mjs` from the nested suites.
When moving tests, adjust imports and keep the files in the package's type-checking scope.

## Test observable behavior

Follow the [test isolation rules](../../rules/testing.md#isolation-and-assertions).

1. Identify the observable result or failure. For a fix, run the failing case before editing the implementation.
2. Keep files sequential. Use `test.concurrent()` only for independent cases that own their data and cleanup.
3. Isolate resources and restore mocks and clocks. Await promise matchers. Advance fake time before awaiting
   a result that depends on a timer. Keep shared mutable state out of concurrent tests.
4. Test inference, narrowing and negative constraints with `@typesec/the/test` and the type checker.
   A passing runtime boolean alone cannot prove a type. Avoid tests that restate declarations or list exports.

```ts
import {expect, test} from "bun:test";

import {ttl} from "@typesec/the/ttl";

test("converts a retry delay to milliseconds", () => {
    const delay = ttl.parse("2h");

    expect(delay).toBe(7200000);
});
```

For an application test, call the project's public operation and check how it uses the delay.
Exercise both outcomes of guards and verify error behavior.

## Verify the split

Run the focused suite first. Then use the project root for these checks.

```sh
bun test                                      # Unit only
bun run test:integration                      # Integration only
bun test --path-ignore-patterns 'vendor/**'   # Both suites
bun run check                                 # Types in both suites
```

The shared Bun configuration excludes `vendor/**` and `**/*.integration.test.*` from the default,
watch and coverage runs. Do not add a `test:unit` script. A CLI override replaces the entire ignore
list, so retain `vendor/**` on every override.

After moving tests, compare the selected files. No file may appear in both separate runs.
Together they must cover the full run. Check that the original cases still run and report missing
services or an empty integration selection explicitly. Sync does not move existing tests.
