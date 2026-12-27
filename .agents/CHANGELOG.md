# TypeSec changelog for agents

Migrations a project that consumes TypeSec has to apply after updating the submodule. Newest first.
Each entry says what changed, what to do and how to check it.

To see the entries added by an update of the submodule, before committing the update:

```sh
git diff -- vendor/typesec                                        # prints the old and the new submodule commit
git -C vendor/typesec diff <old>..<new> -- .agents/CHANGELOG.md   # the entries between them
```

Most entries are applied by `bun vendor/typesec/packages/bootstrap/bin/typesec sync`, which
adds what is missing and asks before replacing differing files and scripts, except VS Code settings
and obsolete file-line migrations. Those run automatically with a backup, including without a terminal. Run sync first, then go through
the entries for what it does not cover. See the [bootstrap guide](../packages/bootstrap/README.md).

## 2026-12-27 — Abort resolves `watch()`

`watch()` and `heartbeat().watch(value)` now resolve when their task is aborted and not only when it is disposed.
A task that waits for them stops on `SIGINT` and `SIGTERM` with `main` and with `cli/unit`. `cli/unit` no longer disposes of
the task at the signal: the unit finishes its work first, and then the task releases its resources.

- Migrate: if a unit waits only for a callback from `use().defer`, replace this wait with `await watch()`. If code must
  wait for the disposal of a controller after its abort, use a promise that `controller.defer` resolves.
- Check: stop each service with `SIGTERM`. It exits with code 0 before the grace period ends.

## 2026-12-27 — Disposal of child controllers

The disposal of a `TaskController` now also disposes of its live children. The children go first and at the same time,
then the controller releases its own resources. An error in one child does not stop the others.

- Migrate: do not use a child from `spawn` after the disposal of its parent. The host waits five seconds for the release
  of the runtime, and this time now includes all children. Manual disposal of a child still works.
- Check: `bun run check` passes. Stop each service with `SIGTERM`: it exits with code 0.

## 2026-12-27 — Validated unit environment

Each unit has a Zod schema that checks the environment after `meta.environment` and supplies defaults.
A class passes its own schema through `super(meta, schema)`. In `WebUnit`, `SiteUnit` and `RPCUnit`,
`context.env.LISTEN` is now an object with options for `Bun.serve` and not a string.
The CLI rejects an invalid environment before `run`. The variable `SHUTDOWN_TIMEOUT` and the flag
`--shutdown-timeout` limit the time from the exit signal to the end of the process.

- Migrate: in subclasses of these units, replace `RunningContext` with `RunningContext<WebEnv>` from `@unit/web`
  and `port: context.env.LISTEN` with `...context.env.LISTEN`. In direct calls of `run`, replace `env: {LISTEN: "0"}`
  with `env: web.resolveEnv({LISTEN: "0"})`. Optionally replace manual checks of `context.env` with an
  [extension of `UnitEnvSchema`](../packages/unit/unit/doc/advanced-usage.md#validate-environment-variables).
  Rename members of your units that are called `resolveEnv`.
- Check: `SHUTDOWN_TIMEOUT=5M bun cli/unit <package>` fails with `Invalid SHUTDOWN_TIMEOUT`.

## 2026-12-27 — Shutdown and cancellation

An abort now passes from a controller to its live children. `SIGINT` and `SIGTERM` abort the runtime with a
`ShutdownException`. A task that this abort interrupts ends the process with code 0. Under `bun --hot`, one signal
ends the process and a reload releases the resources of the replaced generation. The process has 60 seconds after
a signal and five seconds after the release. See the [limits](../README.md#exit).

- Migrate: pass a string or an `ApplicationException` to `TaskController.abort`. Do not call `spawn` or `run` in cleanup:
  after an abort they throw the reason. In work that must finish during shutdown, do not pass `use().signal` to `fetch`
  or a database query. Close timers and connections: five seconds after the release the process exits with code 2.
  Set `SHUTDOWN_TIMEOUT`, for example to `50s`, below `stop_grace_period` in Compose or
  `terminationGracePeriodSeconds` in Kubernetes. The default is 60 seconds.
  Rename the `Hostess` events `termination.enqueue`, `termination.terminate` and `termination.release` to
  `release.enqueue`, `release.release` and `release.done`.
  Reverse the checks that use `TaskController.hasParent()`: it now returns `true` for a child and `false` for the root.
- Check: stop each service with `SIGTERM`. It exits with code 0 before the grace period ends.

## 2026-12-26 — Public resource registries

`@typesec/resource` now exports `resource`, `resolve` and `ResourceRegistry`. Use them for connections and clients that
one process shares and the runtime closes. The placeholder export `foo` is removed.

- Migrate: no action is necessary. To use the package, add `"@typesec/resource": "workspace:*"` to the package that needs it
  and run `bun install`. See the [guide](../packages/resource/doc/quick-start.md).
- Check: `bun run typesec:api show resource` prints the import `@typesec/resource`.

## 2026-12-26 — Unit command in `cli/unit`

`@unit/cli` no longer has the executable `unit`. Run units with `bun cli/unit <package>`. Bun flags before the path,
such as `--hot` and `--no-env-file`, now reach the unit. Sync adds `@unit/cli` to `dependencies` and links `cli`
to `vendor/typesec/cli`.

- Migrate: run `bun vendor/typesec/packages/bootstrap/bin/typesec sync` and commit the link `cli`. If the project
  has its own `cli`, sync keeps it and shows a warning: rename it and run sync again. Accept the change to `.dockerignore`.
  Sync moves `@unit/cli` from `devDependencies` to `dependencies`, so a production install includes it.
  Replace `bun unit run <package>` and paths to `packages/unit/cli/bin/unit` with `bun <flags> cli/unit <package>`
  in Compose files, Dockerfiles and scripts.
- Check: `bun cli/unit --help` prints the usage. Start a unit with `NODE_ENV=development bun cli/unit <package>`.

## 2026-12-25 — Unit environment and listening address

The CLI resolves optional `UnitMeta.environment` entries before it calls `run`. Web, site and RPC
units use [LISTEN](../packages/unit/web/doc/advanced-usage.md#select-the-listening-address) from the resolved environment.

- Replace `context.environment` with `context.env`. Direct callers of `run` must supply the final `env`.
  Remove empty meta maps and replace any old tuple entries with strings or synchronous resolvers.
- Run `bun run check`. Start a web unit with `LISTEN=127.0.0.1:8080` and check a route on that address.

## 2026-12-25 — Shared route pipelines

The [unit skill](skills/typesec-unit/SKILL.md#share-checks-and-headers) now covers shared request
checks, response headers and CORS. The unit guides include runnable examples for web and site routes.

- Run `bun typesec sync` after updating the submodule. Review the new description of `typesec-unit`.
- Check that your agent can find `typesec-unit` for a CORS task and open the
  [shared pipeline example](../packages/unit/web/doc/advanced-usage.md#share-a-request-pipeline-across-routes).

## 2026-12-25 — Bun defaults and skill discovery

The shared rules select Bun for workspace commands and link to the [Bun guide](rules/bun.md).
By default, sync creates short skill entry points in `.agents/skills/` for Codex and `.claude/skills/` for Claude Code.
Each points to the rules index and the full skill in the pinned submodule. The root instruction
files still reference the rules index.
If `.claude/skills` already links to `../.agents/skills`, sync updates the shared entries once.
It warns and keeps any other link, including an absolute path to the same directory.

- Migrate: run `bun typesec sync` interactively after updating the submodule. Review the changes to
  existing skill entry points. Keep the submodule initialized.
- Check: start a new session and confirm that the agent discovers `typesec-development`.
  Follow both links and run sync again to check for skipped files.

## 2026-12-25 — Unit command line

The draft package `@typesec/runner` is now `@unit/cli` in `packages/unit/cli`. The old name and its function `unit` no
longer exist. The new command `unit run <package>` runs the unit that a workspace package exports.

- Migrate: replace `unit` from `@typesec/runner` with `unit` from `@typesec/unit` and remove the old dependency.
  To use the command, add `"@unit/cli": "workspace:*"` to the root `devDependencies` and run `bun install`.
  See the [guide](../packages/unit/cli/doc/quick-start.md). Run `bun typesec sync` to add the new skill `typesec-unit`.
- Check: `grep -rn "@typesec/runner" --include='*.*ts' --include=package.json --exclude-dir=node_modules
  --exclude-dir=vendor .` prints nothing, and `bun unit --help` lists the command `run`.

## 2026-12-24 — MRPC schema types

The schema types in `@mrpc/rpc` now extend the new type `Schema` instead of `z.ZodType`. This makes the editor faster in
a project with a large domain. `contract` now also accepts the schemas of `zod/mini`. Procedures and subscriptions now call
`z.parse(schema, value)` and `z.encode(schema, value)` instead of the methods of the schema.

- Migrate: use `T extends Schema` from `@mrpc/rpc` for helpers that pass schemas to contracts.
  For direct calls to `z.parse` or `z.encode`, retain the concrete schema or constrain `T` to `z.core.$ZodType`.
  Move method overrides into codecs or refinements. In large domains export one namespace per group
  from its own module. Import the groups by name and let TypeScript infer the domain. See the [MRPC guide](../packages/mrpc/rpc/doc/advanced-usage.md#keep-large-domains-responsive-in-the-editor).
- Check: `bun run check` and the tests of the procedures pass.

## 2026-12-24 — Shared development standard

TypeSec rules take precedence over conflicting project conventions. Sync now links both root instruction
files and creates local skill entry points that refer to the pinned checkout.
The [rules index](rules.md) links to individual topics under `.agents/rules/`. Keep the root reference
and update direct links to former sections using the index.

- Migrate: run `bun typesec sync` interactively. Review changes to `AGENTS.md`, `CLAUDE.md` and
  `.agents/skills/`. Keep project instructions outside the managed blocks. Remove duplicate manual links.
- Check: rerun sync. Confirm that no instructions are skipped and that a new agent session discovers
  `typesec-development`. Follow the link to the submodule and verify the import with
  `bun run typesec:api show ttl.parse`.

## 2026-12-24 — MRPC middleware chain

Each call of `use` in `@mrpc/rpc` now adds middleware. Before, `procedure.use(a).use(b)` and
`procedure(contract).use(a).use(b)` ran only `b`. Now `a` runs first and `b` receives the context that `a` returned.
A call without a function, such as `procedure.use(a).use<Context>()`, now keeps `a`.

- Migrate: find each chain with more than one `use` call. If it relied on the replacement, start a new chain from
  `procedure`. Check that `b` accepts the context that `a` returns.
- Check: `bun run check` passes, and the tests of the procedures with middleware pass.

## 2026-12-24 — MRPC packages

`@typesec/mrpc` is now `@mrpc/rpc` in `packages/mrpc/rpc`. The old name no longer exists. The new package `@mrpc/react`
contains `createQuery` and `createUsePending`, and the new package `@mrpc/unit` contains `RPCUnit`.

- Migrate: replace `@typesec/mrpc` with `@mrpc/rpc` in the imports and in each `package.json`, then run `bun install`.
- Check: `grep -rn "@typesec/mrpc" --include='*.*ts' --include='*.tsx' --include=package.json --exclude-dir=node_modules
  --exclude-dir=vendor .` prints nothing, and `bun run check` passes.

## 2026-12-24 — MRPC contracts without an input or output schema

`contract({output})` from `@mrpc/rpc` now accepts `null` as its input. Before, its schema rejected every value, so a
client could not call the procedure. The input type is `null` instead of `unknown`.

A response always has a value. If a procedure returns `undefined`, `client.query` now returns `null` instead of failing.
`backend.query` already returned `null`. The type `ClientResult` now contains `null` in place of `undefined` and `void`.
The output type of a contract without an output schema is `void` instead of `unknown`.

- Migrate: pass `null` to the procedures without an input schema: `client.query({status: [null]})` and
  `resolvers.status(null)`. Compare empty results with `null`, not `undefined`. Add an output schema to each contract
  whose handler returns a value.
- Check: `bun run check` passes.

## 2026-12-23 — Unit meta and file routes

`UnitAbstract` from `@typesec/unit` stores its argument in `meta` instead of `description`. `WebUnit` from `@unit/web`
now runs a server and takes its routes from files. Its meta is `{indexer, environment, statuses?}` instead of `{port}`, and `pipe`
adds the first step instead of returning an empty pipeline.

- Migrate: replace `unit.description` with `unit.meta`. Create the indexer with `index(import.meta)` in the directory
  with the routes and pass it as `indexer`. Replace `web.pipe().pipe(step)` with `web.pipe(step)`. The JSDoc of
  `WebUnit` lists the file names.
- Check: `bun run check` passes.

## 2026-12-23 — Integration test script

`typesec sync` adds the script `test:integration`, which runs only the integration tests. Plain `bun test` still runs
only the unit tests.

- Migrate: run `typesec sync`. If the project already has a different `test:integration` script, sync asks before it
  replaces it. Keep the local script if it prepares services such as a database.
- Check: `bun run test:integration` selects only `*.integration.test.*` files. It fails if the project has none.

## 2026-12-23 — Integration test location

Integration tests no longer sit beside the source. Each one belongs in
`test/<ModuleName>/<TestCaseName>.integration.test.mts`, relative to the source directory. Primary unit tests stay
beside the source.

- Migrate: move `context.integration.test.mts` to `test/context/<TestCaseName>.integration.test.mts`, name it after the
  tested behavior and correct its relative imports.
- Check: `git ls-files '*.integration.test.*' | grep -vE '(^|/)test/[^/]+/[^/]+$'` prints nothing, and the integration
  run selects the same number of tests as before.

## 2026-12-23 — Pipeline classes

`@typesec/pipe` exports the classes `Pipeline` and `ParsedPipeline`. They replace the interfaces with the same names,
so `value instanceof Pipeline` works. Type annotations keep their form, but an object literal with `pipe` and `run` is
no longer a `Pipeline`, and neither is a `DeclaredPipeline`. The new method `origin.isOriginOf(value)` checks that a value
was created from `origin` with `pipe`, and keeps the input and output types.

- Migrate: where a function must accept such a value, replace the parameter type `Pipeline<TInput, TOutput>` with
  `{run(value: TInput): TOutput}`.
- Check: `bun run check` passes.

## 2026-12-23 — Declared pipeline output

`pipeline<TInput, TOutput>()` from `@typesec/pipe` no longer treats the input as `TOutput`. It returns a
`DeclaredPipeline`: the first step receives `TInput`, and intermediate types are free. `run` is callable only when the
last step returns a value compatible with `TOutput`. To validate the result, pass an output schema as the second
argument: `pipeline(schema(In), schema(Out))`. `context(...)` accepts the same forms. A pipeline that starts with `transform` no longer has an untyped `parse`
method at runtime.

- Migrate: in the first step after `pipeline<TInput, TOutput>()`, accept `TInput`. Replace
  `pipeline<TInput, Promise<TOutput>>()` with `pipeline<TInput, TOutput>()`. If you used the two type arguments to cast
  the input, use `pipeline((value: TInput) => value as TOutput)`.
- Check: `bun run check` passes. An error that names `OutputMismatch` marks a pipeline whose last step does not return
  the declared output.

## 2026-12-23 — Removed packages

`@typesec/core`, `@typesec/cli`, `@typesec/serve` and `@typesec/sam` have been removed. `@typesec/unit` keeps its
name but has a new API: `unit` and `UnitAbstract` replace `context` and the protocol classes.
Do not take this revision while a project still needs a package without a replacement.

| Removed                                                                  | Replacement                              |
| ------------------------------------------------------------------------ | ---------------------------------------- |
| `@typesec/sam`                                                           | `@typesec/pipe`, with the same exports   |
| `main`, `runtime`, `heartbeat` from `@typesec/core`                      | `@typesec/runtime`, with a different API |
| `Ref` from `@typesec/core`                                               | `@typesec/the/async`                     |
| Errors from `@typesec/core`                                              | `@typesec/the/errors`                    |
| `service`, `resolve`, `persist` and the other exports of `@typesec/core` | None                                     |
| `runtime.isProduction()` and the other mode predicates                   | `getNodeEnv()` from `@typesec/runtime`   |
| `@typesec/cli`, `@typesec/serve`, `context` from `@typesec/unit`         | None                                     |

- Migrate: replace the imports and the dependencies in `package.json`. Set `NODE_ENV` explicitly: `getNodeEnv()` has
  no default. Pass an abort to child tasks yourself: `@typesec/runtime` does not cascade it.
- Check: a search for `@typesec/(core|cli|serve|sam)` finds nothing, and `bun run check` passes.

## 2026-12-23 — Runtime task context and exit

`TaskController.with` always returns a promise, also for a synchronous function. After a successful entry
task the runtime no longer calls `process.exit(0)`: the process ends when nothing keeps it alive. A failed task or a
failed cleanup still exits with code `1`.

- Migrate: add `await` to `with` calls that used the result directly. Release timers, servers and connections so the
  process can end.
- Check: `bun run check` passes, and the process ends after its main task.

## 2026-12-23 — Bun 1.5.0

The root `packageManager` and the `@types/bun` catalog entry select 1.5.0. `@types/bun` and `bun-types` are listed
in `trustedDependencies`. TypeScript is `^7.1.2`. The shared `bunfig.toml` no longer exempts `@types/bun@1.4.5` and
`bun-types@1.4.5` from the release age gate.

- Migrate: run `typesec sync` and accept the updated `bunfig.toml`. Install Bun 1.5.0 and update the `@types/bun` and
  `typescript` entries of your catalog. `typesec sync` does not change entries that the project already pins.
- Check: `bun --version` prints `1.5.0`, and `bun run check` passes.

## 2026-12-23 — Await promise matchers in Bun 1.5

In Bun 1.5, `expect(promise).resolves` and `.rejects` matchers return a promise and no longer block until
the subject settles. Statements after a matcher without `await` run too early. A mock restored by `using`
can also be gone before the code under test calls it. The `typesec/no-await-bun-expect` rule required the
old form and has been removed from `@typesec/bootstrap/oxlint` and from the `.oxlintrc.json` template.

- Migrate: run `typesec sync` and accept the updated `.oxlintrc.json`. If you keep your own file, delete the
  `typesec/no-await-bun-expect` line: oxlint does not start if the configuration names a missing rule. Add `await` to each `expect(...).resolves` and `.rejects` matcher, and
  make the enclosing test callback `async`. The awaited form also works in Bun 1.4.
- Check: `bun run lint`, `bun run check` and `bun test` pass.

## 2026-12-23 — Primary tests beside sources

The [testing rules](rules/testing.md) place the primary tests of a module beside its source again:
`test/context/Behavior.unit.test.mts` becomes `context.test.mts`, and `Behavior.integration.test.mts`
becomes `context.integration.test.mts`. This replaces the `Behavior` convention of 2026-11-15.
Additional suites with a descriptive name stay in `test/<ModuleName>/`, and fixtures stay in `test/`.
Test selection and `bunfig.toml` do not change.

- Migrate: move each `Behavior` suite beside its module. Update relative imports, paths built from
  `import.meta.dir` and references in documentation. Move snapshots to `__snapshots__/<module>.test.mts.snap`.
  `typesec sync` does not move test files.
- Check: no `Behavior.*.test.*` files remain, `bun run check` passes, and unit and integration runs
  report the same tests as before the move.

## 2026-12-20 — Dispatcher and resource cleanup

`Dispatcher` from `@typesec/the/dispatcher` and its subclass `Ref` no longer extend
`DisposableStack`. They support `dispose()` and `disposed` in browsers without the stack.
Call the function from `listen` to unsubscribe. You can still use `using` where supported.
The optional third argument to `listen` accepts any object with a `dispose()` method.

If your server calls `use`, `defer`, `adopt` or `move` on a dispatcher, import `Dispatcher`
from `@typesec/runtime/dispatcher`. This version and `Hostess` own a native stack.
`move()` closes event subscriptions and transfers resource cleanup to the returned stack.
For a `Ref`, manage extra resources in a separate stack. Replace `instanceof DisposableStack`
checks with a check for the operation you need. Neither dispatcher inherits from the stack.

Run your type checks and test subscription cleanup. For browser clients, check that the
MRPC bundle loads without `DisposableStack`, `Symbol.dispose` or `Map.prototype.getOrInsertComputed`.

## 2026-12-17 — MRPC subscriptions and nested local results

`Backend.query` now returns nested results as declared by `ClientResult`. Replace flat lookups such as
`result["strings.count"]` with `result.strings.count`. For subscription queries, pass a stream registration
callback to `Backend.execute` and implement `subscribe(id)` on the transport. Ordinary encoded queries
still use the same two arguments. See the [MRPC transport notes](../packages/mrpc/rpc/README.md).
Check with `bun test packages/mrpc` and run the consuming project's query tests.

## 2026-12-10 — Braces for all for loops

Run `typesec sync` and accept the updated `.oxlintrc.json` to enable the
`typesec/for-braces` rule from `@typesec/bootstrap/oxlint`. Run `bun run lint`
and wrap each reported loop body in braces.

## 2026-11-21 — Obsolete file-line migrations

`typesec sync` now applies the separate `packages/bootstrap/src/bootstrap/migrations.json` registry.
The initial migration removes the old Yarn-only rules from `.gitattributes`, preserving custom rules.
Matching ignores whitespace around lines and repeated spaces/tabs. After a match is removed, a file
with only blanks or full-line comments is deleted; unchanged files and symbolic links are left alone.
Changed and deleted files are backed up before migration, without confirmation, including in CI.

- Migrate: run `typesec sync`; inspect `.gitattributes` and its backup under `.backup/<time>/`.
- Check: custom attributes survive, a Yarn-only file is removed, and a second sync changes nothing.
- Keep historical migration entries so projects can skip releases. See the
  [bootstrap guide](../packages/bootstrap/README.md#obsolete-file-instructions) for the registry format.

## 2026-11-21 — Bun owns import sorting

VS Code now only removes unused imports on explicit save. Its `source.sortImports` and
`source.organizeImports` actions are explicitly disabled; the configured `bun fmt` formatter
sorts imports on save with the same rules as the CLI. The repository has been formatted with
these rules.

- Migrate: run `typesec sync` to merge the updated VS Code settings, then run `bun fmt`.
- Check: `bun fmt --check` passes and saving a file uses Bun's import grouping.

## 2026-11-21 — Short sync command

Use `typesec sync` instead of `typesec bootstrap sync`. Both forms run the same handler and accept
`--target` and `--no-install`. The old command remains available for existing project scripts.

- Migrate: change the project's `sync` script to `bun typesec sync`, or accept the script update
  offered by sync. Custom script commands still require confirmation before replacement.
- Check: `typesec sync --help` lists the same options as `typesec bootstrap sync --help`.

## 2026-11-21 — Bun 1.4.5 and shared formatting defaults

The root `packageManager` now selects Bun 1.4.5, a security release. GitHub Actions reads this
field through `oven-sh/setup-bun`. The formatter takes line width and line endings from
`.editorconfig`; the duplicate `printWidth` and `endOfLine` options are no longer needed in
`bunfig.toml`. Both root and bootstrap configurations enable `sortImports`.

- Migrate: use Bun 1.4.5, take the updated `bunfig.toml`, and retain `.editorconfig`. Review the
  import sorting diff when running `bun fmt` in a consuming project.
- Check: `bun --version`, `bun fmt --doctor`, `bun fmt --check`, and `bun run check`.
- The `@types/bun` pin is 1.4.5. Exact-version age-gate exceptions allow `@types/bun@1.4.5`
  and `bun-types@1.4.5` immediately. `undici-types@8.13.1` is also exempt and selected by a root
  override because `@types/node` still requests `~8.9.0`. All other versions retain the three-day gate.

## 2026-11-21 — VS Code settings merge automatically during bootstrap sync

Bootstrap no longer ships `.vscode/launch.json`. Existing project debug configurations are kept;
new projects define their own launch configurations when needed.

`bootstrap sync` now merges `.vscode/settings.json` without prompting. Template values win,
nested objects merge, arrays are replaced, and project-only settings survive. Literal top-level
keys listed in the template's adjacent `settings-deletions.json` are removed after merging.
The deletion list is migration metadata and is not copied into consuming projects.

- Migrate: run `typesec bootstrap sync`. A changed settings file is backed up before writing;
  JSONC is accepted, but comments are not retained in changed files.
- Check: inspect the resulting `.vscode/settings.json` and its backup; running sync again with
  unchanged settings leaves the file untouched.

## 2026-11-17 — A service is registered with a value or a factory, never a promise

`service`, `define` and `controller.service` take either a fixed value or a function. A function is
always the factory, and it may return the instance or a promise of it. A promise or another thenable
as the value is now a type error and throws at registration: it used to start an eager build, and
after `unload` the next `resolve` published the same, already disposed instance again.

- Migrate: wrap the promise in a factory and keep the eager start with `lazy: false`, building the
  instance inside the factory: `service(Db, connect())` becomes `service(Db, () => connect(), false)`.
  The factory runs as work of the root controller, not in the caller's context. A generic helper
  that passes its `value: T` through no longer type-checks; type the parameter as `ServiceFactory<T>`.
- Check: `bun run check` passes, which flags every remaining promise or thenable value; at runtime
  such a registration throws `Service Db is registered with a promise or thenable; pass a factory`.

## 2026-11-17 — `unicorn/no-thenable` is an error

The `.oxlintrc.json` template now reports an object, class or export with a `then` member as an
error instead of a warning: `await` and `Promise.resolve` treat such a value as a promise and call
its `then`.

- Migrate: run `typesec bootstrap sync` to take the template. Rename an accidental `then` member;
  where a thenable is the point, as in a test of thenable handling, add
  `// oxlint-disable-next-line unicorn/no-thenable -- <reason>` before it.
- Check: `bun run lint` passes.

## 2026-11-16 — `main` and a top-level `run` wait for eager services

`main(task)`, and `runtime.run` or `run` called from outside every controller, now wait until every
service registered with `lazy: false` or a promise has finished building before they call the task.
A failed eager build rejects the run, or ends `main` with `1`, with the factory's own reason and
without calling the task; with several failures the first registered one wins. A failed build keeps
rejecting later top-level runs until `unload` forgets it. A run nested in a task or a factory does
not wait, so services registered inside the task work as before, and a child controller's
`controller.service()` registrations take no part. A signal during the warmup ends `main` with `0`
without calling the task; under `bun --hot`, a `main` whose warmup a save interrupts ends as
replaced instead of exiting with `1`.

- Migrate: an eager factory must settle without help from the task, or the task never starts; make
  such a service lazy. A top-level run no longer calls its task synchronously. Tests that leave a
  failed eager build behind should `await unload(ref)`, since test files share one process.
- Check: a `lazy: false` factory that throws stops `main` before the task with exit code 1.

## 2026-11-15 — One signal ends the process after cleanup

`SIGINT` or `SIGTERM` now ends the process once the lifecycle's cleanup has finished, also under
`bun --hot` and in `bun test`, which used to keep running until a second signal. Without a running
`main` the signal is raised again after cleanup, so the process ends with the signal's usual code
(130 or 143) instead of 0; a listener of your own for that signal takes over instead. `main` keeps
exiting with `0`, or `1` on failure. A failed cleanup, including one of a generation a hot reload
replaced, ends the process with `1`. Shutdown waits for replaced generations' cleanup still in
progress, without a timeout: a second signal ends the process at once.

- Migrate: scripts or CI steps that expected exit code 0 after a signal without `main` now see 130
  or 143. To handle the signal yourself, register a listener for it. Code that looks for
  `lifecycle.abort` among the signal listeners finds `lifecycle.terminate` instead.
- Check: under `bun --hot`, one Ctrl+C ends the process; in `bun test`, one Ctrl+C stops the run.

## 2026-11-15 — A replaced generation's cleanup failure stops the current one

Under `bun --hot`, a cleanup failure of a generation a reload has replaced is no longer silent: it is
traced, and the first failure of each of its cleanup batches aborts the generation current at that
moment, with the failure as `signal.reason`. A cancellation that already happened keeps its reason,
and a child controller's failure still goes only to whoever closes it.

- Migrate: make disposers that can fail during a reload tolerate it. Under `main` the process ends:
  the replaced generation's `main` exits with `1` when its cleanup fails, and the aborted current
  one finishes its task and exits. Without `main` the application stays stopped until the next save.
- Check: a disposer that throws in the old generation stops the new one with that error as the
  reason.

## 2026-11-15 — A hot reload publishes the new generation first and cancels a pending `exit(0)`

A reload now makes the new generation current before the old one is aborted: abort listeners and
cleanup of the old generation see `globalThis.ReloadController.lifecycle` as the new root instead of
throwing "No lifecycle found". `globalThis.ReloadController` is replaced on every reload, and the
process-wide store keeps only data, so a replaced generation's modules can be collected. An
`exit(0)` scheduled before a reload no longer fires once the reload has replaced the generation
that scheduled it; any other exit code still ends the process.

- Migrate: do not keep a reference to `globalThis.ReloadController` across reloads. It still
  answers with current data, but a held reference keeps the replaced generation's modules from
  being collected.
- Limits: the process-wide store changed shape, so restart a `bun --hot` process that was running
  before the update instead of letting it reload into the new code.
- Check: under `bun --hot`, saving a file right after the entrypoint finished keeps the process running.

## 2026-11-15 — `main` releases its result before the lifecycle and yields to a reload

`main(task)` disposes the task's result as part of the task's work, so the lifecycle closes its
services only after that disposal, even when SIGINT, SIGTERM or a reload closes it first. A result the
lifecycle already owns, such as a returned service instance, is released once through it. Under
`bun --hot`, a `main` whose generation was replaced and that completes successfully no longer calls
`exit(0)`: it resolves `undefined` and the process stays with the new generation. A failure still
exits with `1`.

- Migrate: `main` now returns `Promise<Timer | undefined>`; widen a variable that stores its result
  as `Timer` to `Timer | undefined`. `clearImmediate(await main(task))` needs no change.
- Check: `bun run check` passes; under `bun --hot`, saving the entrypoint keeps the process running.

## 2026-11-15 — Unit and integration test layout

The [testing rules](rules/testing.md) replace tests beside source files with
`test/<ModuleName>/<TestCaseName>.unit.test.mts` or `.integration.test.mts`, relative to the source
module's directory (`.tsx` for JSX). The bootstrap template and TypeSec's root `bunfig.toml` now
exclude `["vendor/**", "**/*.integration.test.*"]`: plain `bun test`, watch and coverage select unit
tests. No `test:unit` script is needed. TypeSec's existing suites have been migrated, preserving
whole suites as `Behavior` where appropriate; its real HTTP suite is integration.

Migrate in a consuming project such as Kitchen:

1. Update the TypeSec submodule to the revision containing this entry, then read the changelog
   entries between the old and new revisions. From the project root, run
   `bun vendor/typesec/packages/bootstrap/bin/typesec bootstrap sync`.
2. Review and accept the `bunfig.toml` update, preserving project-specific settings. Sync offers
   replacement with a backup; non-interactive sync keeps differing files. Confirm `[test]` has
   `pathIgnorePatterns = ["vendor/**", "**/*.integration.test.*"]`. Sync does not migrate test files.
3. Inventory the existing suite before moving it. Preserve the source filename's case in
   `ModuleName`, use PascalCase behavior names and keep tests inside the package's type-checking
   scope. Existing primary suites may become `Behavior`; no need to split every `test()`.
   Update relative imports, fixtures and snapshot locations. Classify real PostgreSQL, Redis, S3
   and HTTP tests as integration, including local HTTP fixture servers. Isolated temporary
   filesystem fixtures may stay unit. A mixed suite remains integration until separated.
4. Update project scripts, CI jobs and test-path references. Watch and coverage inherit the unit
   exclusions; integration and full-suite jobs must explicitly override them. Keep files
   sequential, with no `--parallel`, global `--concurrent` or broad `concurrentTestGlob`.
   Assess isolation before using `test.concurrent()`; tmpfs alone is not case isolation.

Verify with the project's installed Bun and required services available:

```sh
bun test
bun test --path-ignore-patterns 'vendor/**' .integration.test.
bun test --path-ignore-patterns 'vendor/**'
bun run check
bun run lint
bun run fmt:check
```

The CLI ignore option replaces the entire configured list, so retain `vendor/**` in every override.
Compare discovered file lists and pass/skip totals against the pre-migration inventory: unit and
integration must be disjoint and their union must match the full suite, without lost cases or
new skips. Check watch and coverage selection too. Override inherited `NODE_ENV` with `test`
explicitly when necessary. The selection semantics were verified with Bun 1.4.4, including `.mts`
and JSX `.tsx` fixtures; recheck when upgrading Bun.

## 2026-11-14 — Environment and source-map policy

See the canonical [environment policy](rules/environment.md).
This documentation change does not change runtime/API or build configuration.

- Migrate: review feature gates and production artifact delivery against the policy; agree on
  implementation changes separately. Bootstrap sync does not implement these changes.
- Check: interactive features run only in development, tests override inherited `NODE_ENV`, and
  public production artifacts contain no separate or inline maps or source delivery through maps.
  Account for the existing `stage`/`staging` distinction and development fallback.

## 2026-11-14 — Oxlint rules fail lint on errors

The root and bootstrap `.oxlintrc.json` now set all explicitly configured rules to `error`,
except `unicorn/no-thenable`, which remains `warn` pending review of intentional test thenables.
Unused imports and ordinary unused variables now fail `lint --quiet`. Existing exceptions for
`using` declarations and `_`-prefixed variables and arguments remain. The plugin list is unchanged.

Migrate: run `typesec bootstrap sync` and accept the updated `.oxlintrc.json`.
Fix errors reported by `bun run lint`; run `bun x oxlint` to see warnings hidden by `--quiet`.

## 2026-11-14 — `bun check` is the type check, `typescript@7` replaces `@typescript/native-preview`

`bun check`, built into Bun 1.4.4, reads `tsconfig.json`, follows `references` with `-b` and
reports the same errors as TypeScript 7, with the `lib.*.d.ts` files built in and no `typescript`
package. It has no cache and no watch mode. TypeScript 7 itself is published as `typescript@7`
with the binary `tsc`; `@typescript/native-preview` and its `tsgo` have not been published since
July 2026. The scripts are now:

- `check`: `bun check -b -p packages`, the full check, what CI and the check before a commit run.
  Bun runs the built-in command for a `check` script that calls `bun check`; it does not recurse.
- `check:tsc`: `bun tsc -b packages`, and `check:tsc:watch` with `-w`: incremental through
  `.tsbuildinfo`, for the development loop.
- `check:watch` is gone. `typescript` replaces `@typescript/native-preview` in `catalogs.build`
  and `devDependencies`.

`bootstrap sync` now offers to remove what TypeSec stopped shipping, one question each: an obsolete
script, shown with its current value, and an obsolete dev dependency together with its catalog
entries. Without a terminal it removes nothing.

Migrate:

- Run `bootstrap sync`: replace `check`, remove `check:watch` and `@typescript/native-preview`,
  accept `.vscode/settings.json`. It installs `typescript@7` and drops the preview package.
- Agent instructions and docs: `bun run check:tsc:watch` while working, `bun run check` before a
  commit, as `.agents/maintainers.md` says. Anything that called `tsgo` calls `tsc`.
- VS Code: the extension `typescriptteam.native-preview` is now listed as "TypeScript 7" under the
  same id. The template settings point it at `node_modules/typescript` through `js/ts.tsdk.path`,
  so the editor checks with the same version as `bun check`. Keep the extension; without it VS
  Code falls back to its bundled TypeScript 5.

Check: `bun run check` prints `No type errors in … files across … projects`, `bun tsc --version`
prints `Version 7.0.2`, and `grep -rn native-preview package.json` finds nothing.

## 2026-11-13 — Submodules live in `vendor/`, `typesec:api` script

Every check covers the repository's own code only. A submodule changes independently of the project
and is checked by its own pipeline; tested, formatted and linted again in each project that pins
it, its thousands of files slow the development loop and add CI/CD overhead, and nothing found
there is the project's to fix. Submodules are therefore isolated in
`vendor/` at the project root, and the TypeSec submodule has to sit there, at `vendor/typesec`:
`bootstrap sync` refuses to run from a checkout anywhere else. Three things follow from the
directory:

- The shared `bunfig.toml` and `.oxlintrc.json` leave the root `vendor/` out of `bun test`,
  `bun fmt` and oxlint, so a pinned submodule is no longer tested, formatted and linted together
  with the project. A directory named `vendor` deeper in the tree is still checked.
- `bootstrap sync` lists `vendor/*/packages/**` in `workspaces`: the packages of every submodule in
  `vendor/`, at any depth under its `packages/`, are workspace packages of the project.
- `bootstrap sync` adds a `typesec:api` script, `typesec api --root vendor/typesec`. Inside a
  project shaped like TypeSec the plain `typesec api` indexes the project itself, not TypeSec.

Migrate:

- Move the submodule: `mkdir -p vendor && git mv typesec vendor/typesec`. Drop `typesec/packages/*`
  from `workspaces`, and replace `typesec/` with `vendor/typesec/` in scripts and agent instructions
  such as `@vendor/typesec/.agents/rules.md`.
- Run `bun vendor/typesec/packages/bootstrap/bin/typesec bootstrap sync` and accept `bunfig.toml`
  and `.oxlintrc.json`. It adds the workspaces glob and `typesec:api`, then installs.
- Another submodule in `vendor/` with a `packages/` directory joins the workspaces too. If its
  packages name `catalog:` entries the project lacks, `bun install` fails with
  `<name>@catalog: is not in the catalog`: add those entries to the project's catalog.
- Look up what TypeSec provides with `bun run typesec:api search <keywords>`.

Check: `bun test`, `bun fmt --check` and `oxlint` cover the project's own files only, in CI as well:
no job or script points at `vendor/`. `bun run typesec:api search array.uniq` prints
`@typesec/the/array`.

## 2026-11-13 — `.dockerignore` reaches nested packages, their manifests and `vendor/`

The template `.dockerignore` still denies everything by default: what is not allowed by name stays
out of the image. For packages at any depth under `packages/`, and under `vendor/<submodule>/packages/`,
it now allows exactly `src`, `bin`, `package.json`, `tsconfig.json` and `bunfig.toml`. Before, the
manifests of the packages and the whole submodule stayed out of the build context and
`bun install --frozen-lockfile` failed in the image: `workspace … is listed in bun.lock but not on
disk`.

- Migrate: accept the template `.dockerignore` in `bootstrap sync`. Whatever else the image needs,
  the project allows itself, one explicit line per file or directory; do not allow a whole tree
  such as `packages/**`.
- Check: the image build gets through `bun install --frozen-lockfile`.

## 2026-11-15 — `unload` drops builds in flight and every alias of the instance

`unload(ref)` during a build drops that build: callers already waiting still get its result, which
is then released instead of published, and the promise `unload` returns settles after that release,
so it waits for the factory. A failed build is forgotten on `unload`, and the next `resolve` calls
the factory again; without `unload` the failure still stays for every caller. Every registration
holding the unloaded instance, such as `service(A, x); service(B, x)`, drops it too, and a factory
alias like `define("b", () => resolve(A))` rebuilds onto the new instance. `resolve` of an unloaded
value registration rejects with "Service X was unloaded and has no factory".

- Migrate: do not `await unload(ref)` where its build cannot finish first, such as inside that
  service's own factory or before releasing something the factory awaits. Registrations that must
  survive each other's `unload` need distinct instances. To recover from a failed boot,
  `await unload(ref)` and resolve again instead of registering the service anew.
- Limits: an unloaded promise registration awaits the same promise again and gets the released
  instance back; register a factory instead. A factory that hands out an object another
  registration already released publishes it as is.
- Check: `bun test` passes; `await unload(ref)` after a rejected build lets the next `resolve` succeed.

## 2026-11-14 — `unload` returns the release

`unload(ref)` returns `Promise<void>`: it settles when the disposer has finished and rejects with its
failure, a concurrent `unload` joins the same attempt, and an entry with nothing to release resolves
at once. A `resolve` during an unfinished release waits for it before rebuilding. The owner's
`close()` waits for a release in flight. `unload` of an unknown reference rejects instead of
throwing.

- Migrate: `await unload(ref)` wherever the test or the code asserts on the released state next;
  `unload(ref); await tick()` becomes `await unload(ref)`. A dropped promise leaves a disposer failure
  as an unhandled rejection, which exits the process under plain `bun`.
- Check: `bun test` passes; `await unload(ref)` of a failing disposer rejects with that failure.

## 2026-11-14 — Nothing is built after the root began closing

Once the generation's root controller has begun closing, `service()` and `define()` throw
`RuntimeClosedException` before registering anything, and a factory result that lands late is
released, or dropped when it has no disposal hook, instead of published: that `resolve` and every
later one reject with `RuntimeClosedException`, while a factory failure keeps its own reason.
Already built instances still serve shutdown work. `RuntimeClosedException.controller` is no longer
enumerable, so printing the exception no longer dumps the controller.

- Migrate: register services at application setup, not from shutdown work; shutdown work resolves
  only services built before the close began. A value refused by `service()` stays with the caller.
- Check: `bun test` passes; `resolve` of an unbuilt service after `lifecycle.close()` rejects with
  `RuntimeClosedException`.

## 2026-11-13 — Service instances are owned and released once

A disposable service instance, built by its factory or registered as a value, is owned by the root
controller that registered it and disposed once when that controller closes. `unload` releases the
instance through the owner, one microtask later, and the owner's `close()` does not dispose it again.
An instance with both hooks gets `Symbol.asyncDispose` only. `RuntimeController.release(resource)` is
new: it disposes one owned resource ahead of closure. `own` refuses a resource another controller
already owns.

- Migrate: drop manual disposal of services on shutdown; the lifecycle does it. A test that reads
  state right after `unload` awaits a tick first. Never `own` a resolved service on a child
  controller.
- Check: `bun test` passes; a disposable service closes exactly once on `lifecycle.close()`.

## 2026-11-13 — Service factories run under the generation root

`resolve` runs a factory as tracked work of the root controller that registered the service, not in
the context of whichever task resolves it first. A factory that reads `runtime.use()` or
`runtime.signal` gets the root; a child task closing no longer aborts the factory it triggered. Once
the root began closing, `resolve` of an unbuilt service rejects with `RuntimeClosedException`
without calling the factory, and `close()` waits for factories in flight. A synchronous factory
throw is memoized like a rejection, so the factory runs once. `sync()`, `syncArray()` and
`locator()` are deprecated: read services with `await resolve()`.

- Migrate: a factory that must stop with the root should watch `runtime.signal`; one that ignores it
  delays shutdown. Replace `locator(fn)` with `await`ing the handler and `sync(Service)` with
  `await resolve(Service)`.
- Check: `grep -rn "locator(\|sync(" src` finds no service lookups; `bun test` passes.

## 2026-11-13 — `audit` script

`bootstrap sync` adds `"audit": "bun audit --audit-level=high"` to the project's scripts.

- Migrate: run `bootstrap sync`, or add the script by hand.
- Check: `bun run audit` exits with code 0. A high or critical advisory fails it: update the affected
  dependency (`bun update <pkg>`) rather than lowering the level.

## 2026-11-13 — `bun fmt` replaces oxfmt

Formatting runs on Bun's built-in formatter. Its options live in the `[fmt]` section of
`bunfig.toml`; `flavor = "oxfmt"` keeps oxfmt's output, including the 100-column width. Without it,
and without an `.oxfmtrc.json` or an `oxfmt` dependency, Bun formats like Prettier at 80 columns.

- Migrate:
    - Take the `[fmt]` section from the template `bunfig.toml` (`bootstrap sync` offers it). Move any
      option the project's `.oxfmtrc.json` sets on top of the template into `[fmt]` as well.
    - Delete `.oxfmtrc.json` and remove `oxfmt`: `bun remove oxfmt`.
    - Point scripts and CI at `bun fmt` / `bun fmt --check`. Do not name a script `fmt`: `bun fmt`
      runs a script of that name instead of the formatter.
    - VS Code: `bun fmt` has no language server. Format through `jkillian.custom-local-formatters`
      with `bun fmt --stdin-filepath ${file}`, as the template `.vscode/settings.json` does, and
      drop `oxc.enable.oxfmt`. Keep the oxc extension for oxlint diagnostics.
- Check: `bun fmt --doctor` prints no `Still needed: oxfmt` line, and `bun fmt --check` passes
  without reformatting the project. If it does reformat, an option was lost in the move. The line
  `Using oxfmt's defaults` in the doctor's report is expected: it is the `flavor` setting.

## 2026-11-13 — `typesec` binary, `typesec-sync` removed

The bootstrap tools are one binary with namespaces: `typesec api …` and `typesec bootstrap sync`.
`typesec-api` remains an alias of `typesec api`; `typesec-sync` is gone.

- Migrate: replace `typesec-sync` with `typesec bootstrap sync` and `typesec-api` with
  `typesec api` in scripts, docs and agent instructions. A script such as
  `"api": "bun <typesec>/packages/bootstrap/bin/typesec-api"` becomes `".../bin/typesec api"`.
- Check: `grep -rn "typesec-sync" --exclude-dir=node_modules --exclude-dir=typesec .` finds nothing.

## 2026-11-13 — Global virtual store

The template `bunfig.toml` sets `globalStore = true` under `[install]`: `node_modules` links into
Bun's cache instead of holding copies.

- Migrate: accept the template `bunfig.toml`, then `bun install`.
- Never run `bun pm cache rm` afterwards: it breaks `node_modules` in every project that links into
  the cache. Use `bun update <pkg>` or `bun pm cache prune` instead.
- Check: entries under `node_modules/.bun/` are symlinks into Bun's cache, and the test suite passes.
