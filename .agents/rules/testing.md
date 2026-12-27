# Tests

## Classification and layout

- Place the primary unit tests of a module beside its source: `context.mts` is tested by
  `context.test.mts`. Do not place integration tests there.
- Place every integration test in `test/<ModuleName>/<TestCaseName>.integration.test.mts`, and additional unit
  suites for a separate behavior in `test/<ModuleName>/<TestCaseName>.unit.test.mts`, relative to the directory containing the
  source module. `ModuleName` matches the source filename without its extension, preserving case;
  `TestCaseName` describes the tested behavior in PascalCase. Use `.tsx` for tests containing JSX.
  For example, `controller/test/RuntimeController/Ownership.unit.test.mts` tests
  `controller/RuntimeController.mts`. Keep tests within the package's type-checking scope.
- Do not name a suite `Behavior`: a primary unit suite belongs beside the source, and an integration suite needs
  the name of the behavior it tests. Do not split
  every `test()` into a separate file. Shared fixtures stay in `test/`. A mixed suite that uses real external services
  is integration until its independent cases are separated.
- Unit tests run independently of real external services; isolated temporary filesystem fixtures
  are acceptable. Integration tests use real PostgreSQL, Redis, S3, HTTP or Git, including local HTTP
  servers serving synthetic fixtures and clones of a local repository.

## Test selection

- Plain `bun test` runs unit tests only; do not introduce a `test:unit` script. The shared `[test]`
  configuration is `pathIgnorePatterns = ["vendor/**", "**/*.integration.test.*"]`. Watch and coverage
  commands inherit these exclusions. Integration and full-suite runs override them explicitly;
  `typesec sync` adds the `test:integration` script:

    ```sh
    bun run test:integration                      # integration only
    bun test --path-ignore-patterns 'vendor/**'                   # full suite
    ```

    CLI `--path-ignore-patterns` replaces the entire configured list, so every override must retain
    `vendor/**`. Verify that unit and integration selections are disjoint and together retain the
    complete suite; a green unit run alone does not verify integration behavior.

## Isolation and assertions

- Keep test files sequential: do not enable `--parallel`. Use `test.concurrent()` explicitly only
  for independent cases, not a broad `concurrentTestGlob` or global `--concurrent`. Each concurrent
  case owns its data and resources and guarantees cleanup through `finally` or an appropriate
  disposable scope. Shared `resetDatabase`, `FLUSHDB`, mutable hook variables, system clocks and
  global mocks require an explicit isolation assessment. Tmpfs makes storage temporary; it does
  not isolate concurrent cases.
- Use `bun:test`; import the module under test through its `.mjs` specifier.
- Group test statements by purpose. Use a blank line between fixture setup, installing spies or
  listeners, exercising the subject, and checking the result. In multi-step scenarios, give each
  state transition its own group. Keep related assertions together. In fake-timer tests, separate
  clock setup from the protected test body and group each clock advance with its observations.
- Always `await` promise matchers: `await expect(promise).resolves.toBe(value)` and
  `await expect(promise).rejects.toThrow(message)`. Since Bun 1.5 the matcher returns a promise and no
  longer runs the event loop until the subject settles, so without `await` the next statement runs too
  early. With fake timers, advance the clock before the assertion if the promise depends on a timer firing.
- Assert types with `isXEqualToY` and `isXExtendsOfY` from `@typesec/the/test`.
- Cover both the passing and the failing path of a guard.
- Do not add tests that only enumerate exports or re-exports, check that imported symbols exist,
  compare a re-export with its source, or restate a direct type alias or explicitly declared field
  or return type. Use normal typed imports and `bun run check` for those checks.
- Keep type tests for generic inference, narrowing, overload selection and negative constraints.
  Runtime tests must check observable behavior; checking the shape of a dynamically constructed
  value is valid when the typechecker cannot guarantee it.
- Check compatibility aliases through actual operations, not standalone alias identity assertions.
  Identity checks for returned resources, errors or memoized results remain useful behavior tests.
- Do not add empty placeholders or smoke tests without an observable assertion.

```ts
import {describe, expect, test} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";

import {fn} from "./fn.mjs";

describe("fn", () => {
    test("types", () => {
        expect(isXEqualToY<Actual, Expected>(true)).toBeTrue();
    });
});
```
