## Advanced usage

### Define a runnable unit

Use `UnitAbstract` for a description. To run a task with `unit run`, extend `RunnableAbstract`
and implement `run`. The class declares its settings in the meta type. The `unit` factory checks
the settings at compile time and passes them to the constructor.

This example exports a timer from `src/ticker.mts`. Importing the module creates the unit.
The timer starts only when the task runs.

```ts
import {use, watch} from "@typesec/runtime";
import {index, RunnableAbstract, type RunnableMeta, type RunningContext, unit} from "@typesec/unit";

type TickerMeta = RunnableMeta & {readonly intervalMs: number};

class TickerUnit extends RunnableAbstract<TickerMeta> {
    public async run(context: RunningContext): Promise<null> {
        const timer = setInterval(() => console.log(context.path), this.meta.intervalMs);
        use().defer(() => clearInterval(timer));

        await watch();

        return null;
    }
}

export const ticker = unit(TickerUnit, {indexer: index(import.meta), intervalMs: 1000});
```

Set the package entry point to `./src/ticker.mts` and [run the package](../../cli/doc/quick-start.md)
in development mode. The unit prints its package directory once per second. On `SIGINT`, the CLI
disposes of the task. This clears the timer and resolves `watch()`.

### Extend a web unit

For HTTP routes, extend `WebUnit` to keep its route loader, server and shutdown behavior.
If only a group of routes needs the same steps, use a
[shared pipeline](../../web/doc/advanced-usage.md#share-a-request-pipeline-across-routes).
Use a subclass when the same headers must also appear on responses to exceptions.

In the web example, replace `src/web.mts` with this entry point.

```ts
import {unit} from "@typesec/unit";
import {WebUnit} from "@unit/web";

import indexer from "./routes/@indexer.mjs";

class ApiUnit extends WebUnit {
    public readonly base = this.pipe((request) => ({request, headers: this.addHeaders(new Headers())}));

    protected override createErrorResponse(cause: unknown): Response {
        const response = super.createErrorResponse(cause);
        this.addHeaders(response.headers);

        return response;
    }

    protected addHeaders(headers: Headers): Headers {
        headers.set("access-control-allow-origin", "https://app.example.com");
        headers.set("cache-control", "no-store");
        headers.append("vary", "Origin");

        return headers;
    }
}

export const web = unit(ApiUnit, {indexer});
```

In `src/base.mts`, replace the declaration of `base` with `export const base = web.base;`.
Keep the version check and both route files. Each call to `base.pipe(...)` extends the same
initial step. A route that starts with `web.pipe(...)` skips that step.

Repeat `GET /users/42` without `X-API-Version`. The response now includes the allowed origin
and `Cache-Control: no-store` with status 400. Calling `super.createErrorResponse` preserves the
status and error headers such as `Retry-After`. The method receives only the error. This example
uses a fixed origin. Responses such as a router-generated 405 do not pass through this method.

### Resolve environment variables

Any unit can declare `meta.environment`. The CLI takes a snapshot of `Bun.env` before calling
`run` and passes the resolved copy in `context.env`. The process environment stays unchanged.

- Omit the map or an individual key to inherit the corresponding process values.
- Use a string for a fixed value, including an empty string.
- Use a synchronous resolver for a computed value. It receives the original value (possibly
  `undefined`) and the original environment. It cannot read another resolver's output.
- Return `null` or `undefined` to remove the key from the copy. Throw to stop startup.

For example, `environment: {LISTEN: (value, env) => env.NODE_ENV === "test" ? "0" : value}`
requests a free port in test mode. The [web unit](../../web/doc/advanced-usage.md#select-the-listening-address)
declares `LISTEN` in `Bun.Env`. Declare additional keys in your package's augmentation of `Bun.Env`.
Direct calls to `run` bypass the CLI. The caller supplies the final `env` object.
