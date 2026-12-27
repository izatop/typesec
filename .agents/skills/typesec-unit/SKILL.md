---
name: typesec-unit
description: Write, test or run TypeSec units. Use for web, site or RPC units, file routes, shared request pipelines, CORS, response headers, custom unit classes and the command cli/unit.
---

# Write and run a unit

A unit is an object that describes one runnable part of an application. `unit(Class, meta)` creates it.
Creation starts nothing. The unit starts when `cli/unit` or a test calls `run`.

Read the [runtime rules](../../rules/runtime.md). The unit packages are in development. Check each symbol
with `bun run typesec:api show <symbol>` in a consuming project. Use `bun typesec api` in TypeSec.

## Choose the class

| Need                                               | Class              | Package         |
| -------------------------------------------------- | ------------------ | --------------- |
| HTTP API with file routes                          | `WebUnit`          | `@unit/web`     |
| Site where `/users/` redirects to `/users`         | `SiteUnit`         | `@unit/site`    |
| HTTP routes and MRPC backends                      | `RPCUnit`          | `@mrpc/unit`    |
| Queue worker, scheduler or another kind of process | `RunnableAbstract` | `@typesec/unit` |
| Description that does not run                      | `UnitAbstract`     | `@typesec/unit` |

Use an existing class before you write a new one. For MRPC endpoints, follow the
[RPCUnit guide](../../../packages/mrpc/unit/doc/quick-start.md) and the [MRPC skill](../typesec-mrpc/SKILL.md).

## Declare a web unit

1. Create the indexer in `src/routes/@indexer.mts`. It finds the modules in its own directory and subdirectories.

    ```ts
    import {index} from "@typesec/unit";

    export default index(import.meta);
    ```

2. Create the unit in `src/web.mts`. Keep this file outside `routes`, because each module there is a route.

    ```ts
    import {unit} from "@typesec/unit";
    import {WebUnit} from "@unit/web";

    import indexer from "./routes/@indexer.mjs";

    export const web = unit(WebUnit, {indexer});
    ```

3. Export a pipeline by default from each route file, such as `src/routes/users/[id]/@get.mts`.
   Start with `web.pipe` or extend a shared pipeline. The last step must return a `Response` or a promise of one.

    ```ts
    import {schema} from "@typesec/pipe";
    import z from "zod";

    import {web} from "../../../web.mjs";

    export default web
        .pipe((request) => request.params)
        .pipe(schema(z.object({id: z.string().min(2)})))
        .pipe(({id}) => Response.json({id}));
    ```

4. Set `"exports": {".": "./src/web.mts"}` in `package.json`. Declare the imported packages as dependencies.

### Configure the environment

Read `context.env` inside `run`. The CLI applies [optional overrides](../../../packages/unit/unit/doc/advanced-usage.md#resolve-environment-variables)
from `meta.environment` to a copy of `Bun.env`. A resolver receives the original value and environment.
For web, site and RPC units, use [LISTEN](../../../packages/unit/web/doc/advanced-usage.md#select-the-listening-address)
for a port, host and port or Unix socket. Use `environment: {LISTEN: () => "0"}` for a free port with the CLI.
To validate variables or set defaults, pass through `super(meta, schema)` an
[extension of `UnitEnvSchema` or, for web units, `WebEnvSchema`](../../../packages/unit/unit/doc/advanced-usage.md#validate-environment-variables).
Set `SHUTDOWN_TIMEOUT` below the grace period of the container.
Direct calls to `run` must pass the final `env`, for example `env: web.resolveEnv({LISTEN: "127.0.0.1:0"})` in an HTTP test.

### Share checks and headers

When routes share request checks or response headers, define a named pipeline outside `routes`.
For example, put this in `src/base.mts`.

```ts
import {web} from "./web.mjs";

export const base = web.pipe((request) => ({request, headers: new Headers({"cache-control": "no-store"})}));
```

Import `base` in each route and export a branch such as
`export default base.pipe(({headers}) => Response.json({ok: true}, {headers}));`.
Each `.pipe` creates a new pipeline. Reuse the base and create mutable headers per request.
Keep the headers in the value passed between steps until the route builds the response.

For CORS, branch `@options.mts` from the base before authentication or body validation.
See the [GET and preflight example](../../../packages/unit/web/doc/advanced-usage.md#share-a-request-pipeline-across-routes).
To add headers to responses for thrown errors, [extend WebUnit](../../../packages/unit/unit/doc/advanced-usage.md#extend-a-web-unit).
The same pattern works with `site.pipe`. The [308 redirects of SiteUnit](../../../packages/unit/site/doc/advanced-usage.md#check-the-redirect)
bypass route pipelines. Use the canonical path for preflight requests.

### Name the route files

| File                       | Requests                                                          |
| -------------------------- | ----------------------------------------------------------------- |
| `users.mts`                | `/users`, each method without a file of its own, except `OPTIONS` |
| `users/index.mts`          | The same as `users.mts`. Use only one of them.                    |
| `users/@get.mts`           | `GET /users` and `HEAD /users`                                    |
| `users/[id].mts`           | `/users/42`, with `request.params.id`                             |
| `files/[...path].mts`      | All paths below `/files/`, with `request.params.path`             |
| `well-known/@metadata.mts` | No requests. It sets the path segment of the directory.           |

Export `indexer.meta({alias: ".well-known"})` by default from `@metadata.mts` to rename its directory.
The indexer ignores tests, type declarations and names that start with a dot. Put helpers outside `routes`.
On a path without a wildcard or a fallback, unsupported methods other than OPTIONS get 405.
GET also handles HEAD by default.
An OPTIONS request without its own handler can reach `[...path]/@options.mts`.
The unit checks all file names and default exports before the server starts.

### Return errors

Throw an exception from `@typesec/the/errors`. The unit logs it and sends an empty response with the code of its class.
For example, `NotFoundException` gives 404 and `ZodError` gives 400. An unknown error gives 500.
To set the code of your own class, use `statuses: {PaymentRequiredException: 402}` in the meta.
To change the response, override `createErrorResponse` in a subclass.

## Write a custom unit

[Extend RunnableAbstract](../../../packages/unit/unit/doc/advanced-usage.md#define-a-runnable-unit) and implement `run`.
Extend `RunnableMeta` with the settings of the class.

```ts
import {use, watch} from "@typesec/runtime";
import {index, RunnableAbstract, type RunnableMeta, type RunningContext, unit} from "@typesec/unit";

export type TickerMeta = RunnableMeta & {
    readonly interval: number;
};

export class TickerUnit extends RunnableAbstract<TickerMeta> {
    public async run(context: RunningContext): Promise<null> {
        const timer = setInterval(() => console.log("tick", context.path), this.meta.interval);
        use().defer(() => clearInterval(timer));

        await watch();

        return null;
    }
}

export const ticker = unit(TickerUnit, {indexer: index(import.meta), interval: 1000});
```

- Acquire resources in `run`, not in the constructor or at module level. An import must not start work.
- Register cleanup with `use().defer` or `use().use` immediately after you acquire a resource.
- For a unit that runs until shutdown, use `await watch()` or `return heartbeat().watch(null)`.
  A loop that does not observe this event prevents shutdown.
- A pending promise does not keep the process alive. A server, timer or open connection does.
- For a unit that finishes its work, return after the last operation. The process then exits with code 0.
  If a timer, connection or server stays open, the process exits with code 2.
- Return a disposable object, `null` or `undefined`. The runtime disposes of the result.
- Let a startup error reject `run`. Do not call `process.exit`.
- Keep protected methods for the steps that a subclass can replace, such as `createServer` in `WebUnit`.

## Run the unit

Run `bun typesec sync` to add `@unit/cli` and the link `cli`. Then run the unit by package name from the project root.
Put Bun flags such as `--hot` before `cli/unit`.

```sh
NODE_ENV=development bun cli/unit @app/web
```

The entry point of the package must export exactly one runnable unit. The package must belong to the workspace.
`NODE_ENV` is required. Outside test mode, the command disposes of the task on `SIGINT` or `SIGTERM` and waits for cleanup.
See the [command guide](../../../packages/unit/cli/doc/quick-start.md) for package search, `.env` files and exit codes.

Do not call `main` in the module that exports the unit. The command calls it.

## Test the unit

Run the unit in a child controller. Dispose of the controller to stop it.

```ts
import {expect, test} from "bun:test";

import {runtime} from "@typesec/runtime";

import {ticker} from "./ticker.mjs";

test("stops when its task ends", async () => {
    await using controller = runtime().spawn("Ticker");

    const finished = controller.with(() => ticker.run({package: {}, path: import.meta.dir, env: Bun.env}));

    expect(Bun.peek.status(finished)).toBe("pending");

    await controller.disposeAsync();

    expect(await finished).toBeNull();
});
```

Use `with`, not `run`: `run` creates one more child, and disposal of `controller` does not stop it.
Test startup failure and the release of each resource. For a web unit, send real requests in an
[integration test](../../rules/testing.md). Cover a valid request, invalid input and an unsupported method.
Before you report the result, start the package with `cli/unit`, send a request and stop it with `SIGINT`.
