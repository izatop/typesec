## Advanced usage

### Share a request pipeline across routes

Start a shared pipeline with `web.pipe` when several routes need the same checks or response headers.
Each call to `.pipe` creates a new pipeline. It leaves the original available for other routes.
The last step of a route must return a `Response` or a promise of one.

This example lets a page at `https://app.example.com` call `GET /users/42` on another origin.
The client sends `X-API-Version: 1`. The first request triggers an `OPTIONS` check of the
[CORS policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS).

Create `src/routes/@indexer.mts`.

```ts
import {index} from "@typesec/unit";

export default index(import.meta);
```

Export the runnable unit from the package entry point `src/web.mts`.

```ts
import {unit} from "@typesec/unit";
import {WebUnit} from "@unit/web";

import indexer from "./routes/@indexer.mjs";

export const web = unit(WebUnit, {indexer});
```

Keep `src/base.mts` outside `routes` so the indexer does not treat it as a route.
Create a fresh `Headers` object for each request. Pass it to the next step with the request.

```ts
import z from "zod";

import {web} from "./web.mjs";

export const base = web.pipe((request) => {
    const headers = new Headers({
        "access-control-allow-origin": "https://app.example.com",
        "cache-control": "no-store",
        vary: "Origin",
    });

    return {request, headers};
});

const apiVersion = z.literal("1");

export const versioned = base.pipe(({request, headers}) => {
    const version = apiVersion.parse(request.headers.get("x-api-version"));

    return {request, headers, version};
});
```

### Extend the pipeline in a route

Use `versioned` in `src/routes/users/[id]/@get.mts`. It runs the shared step and checks the version
before the route reads the user ID. Pass the headers to the response explicitly.

```ts
import {versioned} from "../../../base.mjs";

export default versioned.pipe(({request, headers, version}) =>
    Response.json({id: request.params.id, version}, {headers}),
);
```

Use `base` directly in `src/routes/users/[id]/@options.mts`. A preflight request lists the header
names the client wants to send. It does not carry the version value. Keep authentication and body
parsing in the branch for the actual request.

```ts
import {base} from "../../../base.mjs";

export default base.pipe(({headers}) => {
    headers.set("access-control-allow-methods", "GET, HEAD");
    headers.set("access-control-allow-headers", "X-API-Version");

    return new Response(null, {status: 204, headers});
});
```

If all routes have the same preflight policy, put the handler in `src/routes/[...path]/@options.mts`
and import `base` from `../../base.mjs`. An explicit `@options.mts` for a path takes precedence.

### Check the branches

- Send `OPTIONS /users/42` with `Origin: https://app.example.com`, `Access-Control-Request-Method: GET`
  and `Access-Control-Request-Headers: X-API-Version`. Expect 204 and the allowed origin, methods and headers.
- Send `GET /users/42` with the same origin and `X-API-Version: 1`. Expect 200 and `{"id":"42","version":"1"}`.
  The response includes the allowed origin and `Cache-Control: no-store`. The preflight headers stay on the other branch.
- Omit the version on `GET`. The schema throws a `ZodError` and the unit returns 400.

When a step throws, `WebUnit` creates a new response. The headers prepared by `base` do not reach it.
To let the browser read that error, [extend the web unit](../../unit/doc/advanced-usage.md#extend-a-web-unit)
and apply the same headers in `createErrorResponse`.

### Select the listening address

`WebUnit`, `SiteUnit` and `RPCUnit` check `LISTEN` with `WebEnvSchema`. In `run`, `context.env.LISTEN` contains
options for `Bun.serve`, for example `{hostname: "127.0.0.1", port: 8080}`.
The CLI applies [environment overrides](../../unit/doc/advanced-usage.md#resolve-environment-variables)
before startup. To request a free port even if the shell sets LISTEN, use
`unit(WebUnit, {indexer, environment: {LISTEN: () => "0"}})`.

| LISTEN                                  | Result                                       |
| --------------------------------------- | -------------------------------------------- |
| Absent                                  | Leave the server address and port to Bun     |
| `3000` or `:3000`                       | Listen on TCP port 3000                      |
| `0`                                     | Let the operating system allocate a port     |
| `127.0.0.1:8080` or `localhost:8080`    | Bind to the specified IPv4 address or host   |
| `[::1]:8080`                            | Bind to the IPv6 loopback address            |
| `unix:/tmp/app.sock` or `/tmp/app.sock` | Listen on a Unix socket at the absolute path |

Ports must be decimal integers from 0 to 65535. Empty strings, relative socket paths and invalid
addresses fail before `run`. When calling `run` directly, resolve the environment first,
for example `web.run({package: {}, path: import.meta.dir, env: web.resolveEnv({LISTEN: "127.0.0.1:0"})})`.

If a subclass creates the server itself, spread the options: `Bun.serve({...context.env.LISTEN, routes})`.
