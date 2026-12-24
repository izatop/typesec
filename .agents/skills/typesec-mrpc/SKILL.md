---
name: typesec-mrpc
description: Design, migrate or test MRPC domains, contracts, middleware, clients, React hooks, HTTP routes and subscriptions. Use TypeScript namespaces for large contract groups to improve editor completion.
---

# Build a typed RPC operation

Read the [architecture rules](../../rules/architecture.md). Search the pinned API with
`bun run typesec:api search --package @mrpc/rpc` in a consuming project. Use `bun typesec api`
in TypeSec. Check the package and public import when `api show Schema` returns several matches.

## Organize the domain first

Give each group its own module and a named export. Use a plain object for a small domain.
For hundreds of contracts, use **one exported TypeScript namespace per group**. This can reduce
the time between editing a query and receiving TypeScript completions. Measure editor latency
separately from request execution time.

In `users.mts`, declare schemas outside the namespace. Export only contracts and nested groups inside it.

```ts
import {contract} from "@mrpc/rpc";
import z from "zod";

const User = z.object({id: z.string()});

export namespace users {
    export const get = contract({input: z.string(), output: User});
    export const list = contract({output: z.array(User)});
}
```

In `domain.mts`, use named imports and let TypeScript infer the complete domain.

```ts
import {domain} from "@mrpc/rpc";

import {users} from "./users.mjs";

export const api = domain("Directory", {users});
```

Register a domain name once. Share this module with the server and the client. Pass groups directly,
for example `domain("Directory", {users, posts})`. Preserve existing query paths when regrouping.
Avoid spreading a namespace or passing an entire module as a group. Use an object for reserved names
such as `delete` or when the toolchain only strips types. See the [domain guide](../../../packages/mrpc/rpc/doc/advanced-usage.md#keep-large-domains-responsive-in-the-editor).

## Implement the shared contract

- Use `@mrpc/rpc` and Zod or Zod Mini. Preserve concrete schema inference in helpers with
  `T extends Schema` from `@mrpc/rpc`. Direct calls to `z.parse` or `z.encode` require a concrete
  schema or a stronger constraint such as `T extends z.core.$ZodType`. Keep conversion in codecs.
- Match the domain tree in the backend. Use `procedure.use<Context>()` for the context type.
  Chained middleware runs in order. Each step receives the previous result. Failure skips the remaining
  steps and handler. A type-only `use<T>()` keeps existing middleware.
- Pass a one-element tuple per selected procedure. Use `[null]` for omitted input. An omitted output
  means the handler returns no value and the query result is `null`. Keep query literals narrow.

In `server.mts`, verify a trusted in-process query and a separate wire operation.

```ts
import {backend, procedure} from "@mrpc/rpc";

import {api} from "./domain.mjs";
import {users} from "./users.mjs";

const server = backend(api, {
    users: {
        get: procedure(users.get, ({input}) => ({id: input})),
        list: procedure(users.list, () => []),
    },
});

const local = await server.query(undefined, {users: {get: ["42"], list: [null]}});
const wire = await server.execute(undefined, {users: {get: ["42"]}});
```

Check `local.users.get.id === "42"` and an empty list. Both `Backend.query` and `Backend.createStatic` bypass schema
validation. Use `execute` to verify decoding, output encoding and rejection of invalid wire values.
Earlier operations can already have run when a later input fails.

## Select the adapter

- **HTTP** — pair `client(api, new ClientFetchProtocol("/rpc"))` with [RPCUnit.serve](../../../packages/mrpc/unit/doc/quick-start.md)
  from `@mrpc/unit`. The route creates context before reading JSON and checks the whole query before
  executing procedures. Keep input checks free of side effects because execution validates them again.
  Inspect `ClientError.code` and `issues` even on HTTP 200.
- **React** — use [createQuery](../../../packages/mrpc/react/doc/quick-start.md) from `@mrpc/react` outside
  the component. Select the shape with `{users: {get: []}}`, then call the hook with `{users: {get: ["42"]}}`.
  Each hook shares one result. Use separate hooks for independent queries. Test initial suspension,
  foreground refresh with `update` and background refresh with `lazy`. A failed background query keeps the last result.
  After a background change pass the current query explicitly. With no arguments, both methods reuse
  the initial query or the latest foreground update.
- **Subscriptions** — use `subscription(itemSchema)` and an async generator. The built-in HTTP pair does
  not support streams. For a custom [transport](../../../packages/mrpc/rpc/doc/architecture.md#transport),
  register the encoded stream with `execute` and implement `IClientProtocol.subscribe`. Verify first read,
  invalid items and early cancellation.

Test client encoding and decoding through an isolated protocol. In TypeSec use `ClientTestProtocol`.
In a consuming project implement the public `IClientProtocol` interface. Mock fetch separately for HTTP
serialization. Put real HTTP servers in [integration tests](../../rules/testing.md).
