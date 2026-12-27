# TypeSec – Project Context

## 📌 Core Idea

TypeSec is a set of **TypeScript-first packages** for describing **data contracts, pipelines and application lifecycles**.

## 🏗️ Architecture

- **Runtime** (`@typesec/runtime`):
    - One shared `RuntimeController` is the root of the task tree. `use()` resolves the active `TaskController` through
      `AsyncLocalStorage`.
    - A controller is an `AsyncDisposableStack` with an abort signal. The parent tracks its children and passes
      its abort to them.
    - A host for each environment (`production`, `development`, `stage`, `test`) handles process signals and shutdown.
    - `Hostess` on `globalThis` counts the generations of a hot reload and releases the hosts of replaced generations.
    - Contracts and limits: README, "Runtime".
- **RPC** (`@mrpc/rpc`): contracts are independent of the transport. For large domains, use
  [one TypeScript namespace per group](packages/mrpc/rpc/doc/advanced-usage.md#keep-large-domains-responsive-in-the-editor)
  to reduce query completion time in the editor. Import each group by name and infer the domain type.

- **Numbers policy** (`packages/the/src/numbers.mts`):
    - `numbers.is(value)`: JS number (excludes `NaN`, allows `±Infinity`). Low-level utility.
    - `numbers.isFinite(value)`: excludes `NaN` and `±Infinity`.

## 🚚 Transport & Execution

- **HTTP/2 + Streams**: primary transport for request/response and streaming results. Works well with standard HTTP infra.
- **SSE (Server-Sent Events)**: preferred for server→client subscriptions and push updates (auto-reconnect, Last-Event-ID).
- **Fetch with upload streams**: where supported, `fetch({... , body: ReadableStream, duplex: 'half'})` is used for client→server
  streaming uploads. For full duplex, use two channels: one uplink (fetch), one downlink (SSE or response stream).

## 📦 Packages (overview)

- `@typesec/the`: foundational utilities (types, arrays, numbers, strings, date, asserts).
- `@typesec/runtime`: application lifecycle, tasks, cancellation and cleanup.
- `@typesec/resource`: lazy shared resources that close with the runtime or a task.
- `@typesec/pipe`: typed pipelines and state transitions.
- `@mrpc/rpc`: contract-first RPC.
- `@mrpc/react`: React hooks for MRPC queries.
- `@mrpc/unit`: web unit that serves MRPC backends, in development.
- `@typesec/unit`, `@unit/web`, `@unit/site`: unit declarations, in development.
- `@unit/cli`: the command `bun cli/unit <package>`, in development.
- `@typesec/bootstrap`: project scaffolding and the API index.
- `@typesec/tracer`: structured logging/tracing.

## 📦 Projects Using TypeSec

1. **Crypto-acquiring system** (already in development).
2. **Prediction service** (tarot/astrology; generates results based on birth date & place).
3. **ERP for restaurant** (kitchen + finance management for plov business).

## 📚 Conventions

- Packages follow the naming: `@typesec/package-name`.

### Testing

- Put the primary tests of a module beside its source: `foo.mts` and `foo.test.mts`.
- Put additional suites in `test/<Module>/<TestCaseName>.unit.test.mts` or `.integration.test.mts`, relative to the source
  directory. `<Module>` is the source filename without its extension; preserve its casing.
  See the [testing rules](.agents/rules/testing.md) for classification, isolation and execution.
- Runner: Bun Test. Import assertions from `bun:test`.
    - Example: `import {describe, expect, test|it} from "bun:test"`.
- Imports inside tests:
    - Import the module under test through a `.mjs` specifier relative to the test file: `./foo.mjs` from
      `foo.test.mts`, `../../foo.mjs` from `test/foo/Regression.unit.test.mts`.
    - Type-level helpers live in `@typesec/the/test` (or a relative `.mjs` import within `@typesec/the`). Use them for meaningful compile-time checks.
- Type-level assertions pattern:
    - `isXEqualToY<X, Y>(true)` for `Equal<X, Y>`.
    - `isXExtendsOfY<X, Y>(true)` for `Extends<X, Y>`.
- Example test:

    ```ts
    import {describe, expect, test} from "bun:test";

    import {fn} from "../../fn.mjs";

    describe("fn", () => {
        test("invoke", () => {
            expect(fn.invoke("a")).toBe("a");
        });
    });
    ```

- Execution:
    - Unit tests: `bun test`; integration tests: `bun test --path-ignore-patterns 'vendor/**' .integration.test.`
    - Watch: `bun --watch test`
- Scope and style:
    - Prefer fast, isolated unit tests without external I/O.
    - Keep files small and focused.
    - Separate arrange, act and assert with blank lines, but keep consecutive single-line statements of one phase together. After an expanded multiline statement, leave a blank line before the next statement, even within the same logical phase.
    - Test observable behavior instead of export inventories, alias declaration mirrors, or empty placeholders.
    - For runtime guards, exercise both positive and negative paths.
    - Keep compile-time tests for generic inference, narrowing, overload selection, and negative constraints.

---
