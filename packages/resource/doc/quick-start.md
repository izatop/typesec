## Quick start

Register a connection once. The first request creates it, and the runtime closes it during shutdown.

1. Add `"@typesec/resource": "workspace:*"` to `dependencies` of the package that uses it. Then run `bun install`.
2. Register the resource at module level. Registration does not call the factory:

    ```ts
    import {resource} from "@typesec/resource";
    import {SQL} from "bun";

    export const db = resource(() => new SQL({url: Bun.env.DATABASE_URL, max: 5}));
    ```

3. Request the resource inside a task:

    ```ts
    import {resolve} from "@typesec/resource";

    import {db} from "./db.mjs";

    export async function countUsers(): Promise<number> {
        const sql = await resolve(db);
        const [row] = await sql`select count(*)::int as count from users`;

        return row.count;
    }
    ```

All callers get the same `SQL` client. If the factory fails, the request rejects and the next request calls the factory again.

### Release a client without `Symbol.dispose`

The container releases only objects with `Symbol.dispose` or `Symbol.asyncDispose`.
`SQL` has this method. `RedisClient` does not have it, so add the cleanup in the factory:

```ts
import {resource} from "@typesec/resource";
import {toDisposable} from "@typesec/the/disposable";
import {RedisClient} from "bun";

export const redis = resource(() => {
    const client = new RedisClient(Bun.env.REDIS_URL);

    return Object.assign(
        client,
        toDisposable(() => client.close()),
    );
});
```
