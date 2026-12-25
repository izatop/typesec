## Advanced usage

### Configure a site

`SiteUnit` inherits `indexer`, `environment` and `statuses` from `WebUnit`. It adds redirects for
paths with a trailing slash. Configure the address through [LISTEN](../../web/doc/advanced-usage.md#select-the-listening-address).
The example uses the value from the environment or defaults to a local TCP address.

Use the [web route indexer](../../web/doc/advanced-usage.md#share-a-request-pipeline-across-routes).
Create the package entry point in `src/site.mts`.

```ts
import {unit} from "@typesec/unit";
import {SiteUnit} from "@unit/site";

import indexer from "./routes/@indexer.mjs";

export const site = unit(SiteUnit, {indexer, environment: {LISTEN: (value) => value ?? "127.0.0.1:3000"}});
export const base = site.pipe((request) => ({request, headers: new Headers({"cache-control": "no-store"})}));
```

Export a branch of `base` from `src/routes/users/@get.mts`.

```ts
import {base} from "../../site.mjs";

export default base.pipe(({headers}) => new Response("Users", {headers}));
```

### Check the redirect

Request `/users/?page=2` with redirect following disabled. Expect 308 and `Location: /users?page=2`.
The redirect bypasses `base`. A request to `/users?page=2` runs the pipeline and returns 200 with
`Cache-Control: no-store`.

- The root and wildcard routes keep the trailing slash. For example, `/files/a/` gives
  `request.params.path` the value `a/` for `files/[...path].mts`.
- An exact nested wildcard pattern suppresses redirects for every method on the parent path.
  With `docs.mts` and only `docs/[...path]/@options.mts` below it, `GET /docs/` returns 404.
  Use the same parameter names in the parent and the wildcard pattern.
- Use the canonical URL for preflight requests. With `users/@options.mts`, `OPTIONS /users/`
  returns a redirect. Only `OPTIONS /users` reaches that handler.
