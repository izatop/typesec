# TypeSec

TypeSec is a set of TypeScript-first packages for building services whose shape is described by types.

It covers the application lifecycle, typed RPC, validation pipelines and a foundation of utilities.
The pieces are separate packages, so a project takes only the ones it needs.

Runtime: [Bun](https://bun.com). Sources are `.mts`, imported through their `.mjs` specifiers, and run without a
build step.

## Install

TypeSec is not published to npm. A project consumes it as a git submodule and resolves the
`@typesec/*` specifiers through its own workspaces:

```sh
git submodule add https://github.com/izatop/typesec.git vendor/typesec
```

```json
{
    "workspaces": {
        "packages": ["packages/*", "vendor/*/packages/**"]
    }
}
```

TypeSec's packages reference their shared dependencies through `catalog:`, which resolves against
the workspace root — your project, not the submodule. Your catalog therefore has to carry the
entries the packages name; the `workspaces.catalog` of this repository is the reference list, and a
missing one fails `bun install` with `<name>@catalog: is not in the catalog`.

`vendor/` at the project root is the place for submodules. Checks cover the repository's own code
only, so the shared configuration leaves `vendor/` out of `bun test`, `bun fmt` and oxlint: a
submodule changes independently and is checked by its own pipeline, and re-running its tests and lint
in every project that pins it slows the development loop and adds CI/CD overhead. From a standalone TypeSec checkout, initialize an empty project with:

```sh
bun typesec sync -t /path/to/project
```

This initializes Git, adds TypeSec at `vendor/typesec`, creates a private `package.json` and
runs the sync described below. An existing project reuses its vendored checkout and manifest.
Paths below assume `vendor/typesec/`. Scaffolding the shared lint, format and TypeScript
configuration into an existing project:

```sh
bun vendor/typesec/packages/bootstrap/bin/typesec sync
```

The command adds what the project is missing: the configuration files, the packages of every
submodule in `vendor/` to `workspaces`, the entries of TypeSec's catalog, the dev dependencies and the shared
scripts (`check`, `test`, `lint`, `audit`, `fmt:check`, `sync`, `typesec:api` and their variants),
then runs `bun install`. It never changes a catalog entry or dependency the
project already pins. Except for VS Code settings and obsolete file-line migrations, a file or script
the project has in a different form is shown as a diff and
replaced only if you agree; a replaced file moves to `.backup/<time>/`, which is added to
`.gitignore`. Without a terminal it keeps these differing files and scripts. `--no-install` skips the install.

VS Code settings merge automatically, including without a terminal: template values win, project-only
settings survive, and listed obsolete keys are removed. Changed settings are backed up; JSONC comments
are not preserved when rewriting. See the [bootstrap guide](packages/bootstrap/README.md) for migration
semantics, project-owned debug configurations and shared formatting defaults. Separate file migrations
remove known obsolete lines automatically, backing up originals and deleting files left with only
comments or whitespace. Custom instructions survive; the first migration retires old Yarn attributes.

### Package cache

The shared `bunfig.toml` turns on Bun's global virtual store (`install.globalStore`): packages are
unpacked once into Bun's cache, and each project's `node_modules` links into it. Installs after a
fresh checkout or `rm -rf node_modules` are much faster, and the copies are shared across projects.

The cost is that every such project depends on the cache directory. `bun pm cache rm` empties it,
including the store, and breaks `node_modules` in every project on the machine until `bun install`
runs in each of them again. You rarely need it:

| Goal                             | Command                                       |
| -------------------------------- | --------------------------------------------- |
| Pick up a version just published | `bun update <pkg>` or `bun add <pkg> --force` |
| Free disk space                  | `bun pm cache prune` (keeps the store)        |
| See the cache directory          | `bun pm cache`                                |

Reach for `bun pm cache rm` only when the cache itself is corrupt or the store has grown too large,
and run `bun install` in your projects afterwards.

## Typed RPC

Share one `@mrpc/rpc` domain between the client and backend. A contract describes the input and output
with Zod or Zod Mini schemas. The backend pairs each contract with a procedure.

Use plain objects for small groups. In domains with hundreds of contracts, export one TypeScript
namespace per group from its own module to speed up editor completion. Import the groups by name and
let TypeScript infer the domain. See the [large domain example](packages/mrpc/rpc/doc/advanced-usage.md#keep-large-domains-responsive-in-the-editor).

```ts
import {backend, client, ClientFetchProtocol, contract, domain, procedure} from "@mrpc/rpc";
import z from "zod";

const CountChars = contract({input: z.string(), output: z.number()});

const Api = domain("Api", {
    strings: {count: CountChars},
});

const server = backend(Api, {
    strings: {count: procedure(CountChars, ({input}) => input.length)},
});

await server.execute(undefined, {strings: {count: ["Hello"]}});
// {strings: {count: 5}}
```

The caller uses the same domain, so a query is checked against the contracts and the result is typed by them:

```ts
const api = client(Api, new ClientFetchProtocol("/rpc"));

await api.query({strings: {count: ["Hello"]}});
// {strings: {count: 5}}
```

Supply each input in a one-element tuple. Pass `[null]` when the contract omits its input schema.
A procedure without an output schema returns no value and the query reports `null`.

For trusted local calls, `server.query` and `server.createStatic` bypass schema validation.
Use `server.execute` to decode inputs and encode results. For subscriptions, use an async generator
with `subscription(...)` and a [stream-capable protocol](packages/mrpc/rpc/doc/architecture.md#transport).
The built-in HTTP client and server support ordinary queries only.

## Pipelines and state

`@typesec/pipe` composes validation, actions and state transitions into typed pipelines. A pipeline stays
synchronous until a stage returns a thenable.

```ts
import {match, pipeline, refine, schema, transitions} from "@typesec/pipe";
import z from "zod";

const parseLength = pipeline(schema(z.string())).pipe((value) => value.length);

parseLength.parse(fromRequest); // accepts unknown, validates, returns number
```

`transitions` describes named states and the moves between them, `refine` narrows a value to one of them, and
`match` runs the single handler for the state a value is in. See [the pipeline guide](packages/pipe/README.md)
for the full treatment.

## Runtime

`@typesec/runtime` runs the entry task, tracks its child tasks and releases their resources.

```ts
import {main, runtime, use} from "@typesec/runtime";

void main(async () => {
    const db = await Database.connect(url);
    use().defer(() => db.close());

    await runtime().run(() => db.migrate());
});
```

`main` runs the task in a child of the shared runtime controller. When the task ends, the runtime releases
the resources of the task and then its own.

- `use()` returns the controller of the active task. `runtime()` returns the shared controller, even inside a task.
- `run(task)` runs a task in a new child controller. It disposes of the task result and the child before it returns.
  A task returns a disposable object, `null` or `undefined`. Any other result makes `run` fail.
- `spawn(label)` creates a child controller. The label appears in the task path that `TaskController.getPath(error)`
  returns.
- `with(fn, controller)` calls a function in the context of a controller. It always returns a promise.
- `watch()` returns a promise that resolves when the controller is aborted or disposed. Use `heartbeat()` to group
  watches and `heartbeat().watch(value)` to resolve a watch with a value.
- A controller is an `AsyncDisposableStack`. Register cleanup with `use`, `adopt` or `defer`.

### Cancellation

An abort passes from a controller to its live children, but not to its parent. In every environment except `test`,
`SIGINT` and `SIGTERM` abort the shared controller with a `ShutdownException`, so each task can read `use().signal`:

```ts
const {signal} = use();

for (const item of items) {
    if (signal.aborted) break;

    await save(item);
}
```

- An abort resolves `watch()` and `heartbeat()`. It does not dispose of a controller: `run` does this when the task returns.
- After an abort, `spawn` and `run` fail with the abort reason. Do not call them in cleanup.
- `wait(delay)` rejects with an `AbortError`. Do not ignore this error in a loop: the next `wait` rejects
  immediately and the loop blocks the process.
- `isCausedBy(error, signal.reason)` from `@typesec/the/errors` tells an abort from other failures.

### Exit

After a successful task, the runtime releases the resources. The process ends when nothing keeps it alive.
If the task fails, the runtime logs the error, releases the resources and exits with code `1`.
If a signal interrupts the task and the abort is the cause of the failure, the exit code is `0`.
In `development`, the process exits immediately after the release that follows a signal, also under `bun --hot`.

The runtime limits the time of each step:

| Step                                       | Limit      | Exit code after the limit |
| ------------------------------------------ | ---------- | ------------------------- |
| From the signal to the end of the process  | 60 seconds | `1`                       |
| Release of the runtime resources           | 5 seconds  | `1`                       |
| From the release to the end of the process | 5 seconds  | `2`                       |

A failed release also gives code `1`. Code `2` means that the work is complete, but a timer, connection or server
is still open. Register its cleanup with `use().defer`. Docker and Kubernetes treat each nonzero code as a failure
and can restart the process.

To change the first limit, pass `main(task, {shutdownTimeout: "50s"})` or, for a unit, set
[`SHUTDOWN_TIMEOUT`](packages/unit/cli/doc/quick-start.md#shutdown).
Set the grace period of the container to more than this limit. By default, Docker waits 10 seconds and
Kubernetes waits 30 seconds before they kill the process. A second signal ends the process immediately.
In the `test` environment, the runtime never ends the process.

### Environment

`NODE_ENV` is required. The accepted values are `production`, `development`, `stage` and `test`. Any other value, or
no value, fails validation when the runtime controller is created. `getNodeEnv()` returns the validated value.

Breaking changes and their migrations are listed in [`.agents/CHANGELOG.md`](.agents/CHANGELOG.md).

## Packages

| Package                                    | What it is                                                                 |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| [`@typesec/the`](packages/the)             | Foundation: type utilities, guards, collections, dates, TTLs, environment. |
| [`@typesec/tracer`](packages/tracer)       | Structured, tagged tracing.                                                |
| [`@typesec/runtime`](packages/runtime)     | Application lifecycle: tasks, cancellation, resources and shutdown.        |
| [`@typesec/resource`](packages/resource)   | Lazy shared resources that close with the runtime or a task.               |
| [`@typesec/pipe`](packages/pipe)           | Typed pipelines and state transition graphs.                               |
| [`@mrpc/rpc`](packages/mrpc/rpc)           | Contract-first RPC over Zod, shared by backend and client.                 |
| [`@mrpc/react`](packages/mrpc/react)       | React hooks for MRPC queries.                                              |
| [`@mrpc/unit`](packages/mrpc/unit)         | Web unit that serves MRPC backends over HTTP. In development.              |
| [`@typesec/unit`](packages/unit/unit)      | Base class and factory for unit declarations. In development.              |
| [`@unit/cli`](packages/unit/cli)           | Command `cli/unit` for the unit of a workspace package. In development.    |
| [`@unit/web`](packages/unit/web)           | Web unit built on `@typesec/unit`. In development.                         |
| [`@unit/site`](packages/unit/site)         | Web unit for sites that people and search engines visit. In development.   |
| [`@typesec/bootstrap`](packages/bootstrap) | Project scaffolding and the API index below.                               |

`@typesec/the` depends on no other package. `@mrpc/rpc` and `pipe` need only `the` and third-party libraries, so either
can be used on its own.

## API index

`typesec api` reports the public API of the project — every function, type, class and namespace member, with the
specifier to import it from and the line that declares it. It is meant for agents and for anyone who would
rather ask than grep.

```sh
bun packages/bootstrap/bin/typesec api packages            # the package map and documentation coverage
bun packages/bootstrap/bin/typesec api search unique       # keyword search over names and descriptions
bun packages/bootstrap/bin/typesec api show array.uniq     # one symbol in full
```

```
$ bun packages/bootstrap/bin/typesec api search unique
@typesec/the/array  array.uniq<T>(values: T[]): T[] (+1 overloads)
                    Keeps the unique values, comparing the values themselves or the result of `map`.
```

Nothing in the index is TypeSec-specific: it reads any repository shaped the same way, meaning a
`packages/tsconfig.json` that lists the packages as project references, each with an `exports` map
and `.mts` or `.tsx` sources under `src/`. Without `--root` the command indexes the project around
the working directory, and falls back to the checkout the binary belongs to when there is none. A
consuming project is usually shaped like TypeSec, so there the plain command reports the project's
own packages and TypeSec's API takes `--root`:

```sh
bun vendor/typesec/packages/bootstrap/bin/typesec api packages                         # your own project
bun vendor/typesec/packages/bootstrap/bin/typesec api --root vendor/typesec packages   # TypeSec
```

`typesec sync` gives the project a `typesec:api` script for the second form, so looking up
what TypeSec provides is `bun run typesec:api search unique`. The script calls the short `typesec`
binary, which resolves only where `@typesec/bootstrap` is a dependency of the project: listing the
submodule in `workspaces` is not enough, because Bun links a binary only for a package something
depends on. Sync adds that dependency too. The former `typesec-api` binary remains as an alias of
`typesec api`.

The examples below shorten the invocation to `typesec api`.

Every keyword has to match, and filters narrow further:

```sh
typesec api search parse --package the --kind function
typesec api search --category state
typesec api search --undocumented
```

`--kind` groups the labels the way a caller thinks about them: `function` covers namespace members and class
methods, `type` covers interfaces, `const` covers namespace objects. `--json` and `--yaml` give the same data
machine-readably. Nothing is generated or committed: the index is parsed from source on each run, in under
a tenth of a second.

The same index is available in process:

```ts
import {indexProject, search} from "@typesec/bootstrap/api";

const index = await indexProject("./typesec");
const found = search(index, {keywords: ["ttl"], kind: "function"});
```

A symbol its own module exports but no entry point re-exports is listed as `internal` rather than hidden, which
is how an unreachable export becomes visible.

## Documentation tags

The index reads JSDoc, so a description lives next to the code it describes and cannot drift from it. The
vocabulary is deliberately small:

```ts
/**
 * Keeps the unique values, comparing the values themselves or the result of `map`.
 * @category collection
 * @example array.uniq(users, (user) => user.id)
 */
```

- the first paragraph is the description;
- `@category` groups a symbol by function, which is what `search --category` filters on;
- `@example` is a one-liner, or an indented block;
- `@see` and `@deprecated` carry the rest.

`typesec api search --undocumented` lists whatever is still missing one.

## Agent rules

In TypeSec itself, run `bun typesec sync` to create the local link `.claude/skills` → `../.agents/skills`.
Sync keeps an existing link and warns if its target differs, including an absolute path to the same directory.

Run `bun typesec sync` from the consuming project root. Sync connects `AGENTS.md` and `CLAUDE.md` to
the [TypeSec standard](.agents/rules.md), including [Bun defaults](.agents/rules/bun.md).
Sync creates skill entry points in `.agents/skills/` for Codex and `.claude/skills/` for Claude Code.
The pinned submodule supplies the [topic rules](.agents/rules) and full [skills](.agents/skills).
Use the task table in the standard to select only the relevant documents.
Apply the shared rules first, then the relevant skills, then local conventions. Report conflicts.

Review the proposed insertions in existing files. Sync keeps them unchanged without approval.
See the [bootstrap guide](packages/bootstrap/doc/advanced-usage.md#agent-instructions) for updates and conflict handling.

Search the framework before implementing a utility. The script selects the submodule even when the
project has its own API index.

```sh
bun run typesec:api search <keywords>
```

## Conventions

- Sources are `.mts` and import each other through `.mjs` specifiers.
- Packages are named `@typesec/<name>`; helpers are imported through their subpath — `@typesec/the/fn`, not the
  package root.
- The primary tests of a module live beside it: `context.mts` and `context.test.mts`. Additional suites
  live in `test/<ModuleName>/<TestCaseName>.unit.test.mts` or
  `test/<ModuleName>/<TestCaseName>.integration.test.mts`, relative to the source module's directory.
  Preserve the source filename's case in `ModuleName`; use PascalCase behavior names and `.tsx` for JSX.
  Tests remain within the package's type-checking scope.
  See the canonical [testing rules](.agents/rules/testing.md) for classification, execution and isolation.
  Tests run on Bun's test runner. Type-level assertions use the helpers in `@typesec/the/test`:

    ```ts
    import {isXEqualToY} from "@typesec/the/test";

    expect(isXEqualToY<Actual, Expected>(true)).toBeTrue();
    ```

- The package list of the build lives in `packages/tsconfig.json`, which is also what the API index reads.

```sh
bun run check       # typecheck every package with bun check
bun run check:tsc:watch   # incremental tsc -b while editing
bun test            # unit tests; watch and coverage use the same exclusions
bun run test:integration                                      # integration only
bun test --path-ignore-patterns 'vendor/**'                   # full suite
bun run lint        # oxlint
bun run fmt:check   # bun fmt
```

The CLI ignore option replaces the configured list; always retain `vendor/**` in overrides.
Test files run sequentially. Enable concurrency only with `test.concurrent()` for independent cases.

GitHub Actions runs type checking, unit and integration tests, lint, formatting checks and a dependency
audit on pushes to `main` and pull requests. Jobs have a ten-minute timeout and use the Bun version
from `packageManager`. Pull requests also run dependency review. Coverage collection and report uploads
are currently disabled in CI; `bun run test:coverage` remains available locally.

## Status

In active development, pre-1.0. Package APIs may still change between versions.
