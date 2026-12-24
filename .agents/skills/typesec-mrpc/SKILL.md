---
name: typesec-mrpc
description: Use when designing or testing MRPC contracts, backend procedures, clients, React hooks, HTTP routes or subscriptions in a TypeSec project.
---

# Build a typed RPC operation

Read the [architecture rules](../../rules/architecture.md). Check `api show contract` and
`api show procedure` against the pinned framework. Keep the domain independent of the transport.

## Select the package

The `packages/mrpc/` directory contains three workspace packages. Declare only the dependencies
used by each component. Use full names in `api search --package` and `api docs --package`.

| Package       | Responsibility                                                                        |
| ------------- | ------------------------------------------------------------------------------------- |
| `@mrpc/rpc`   | Shared contracts and domains, server procedures, clients, protocols and subscriptions |
| `@mrpc/react` | React queries with `createQuery` and asynchronous hooks with `createUsePending`       |
| `@mrpc/unit`  | HTTP routes for a backend with `RPCUnit.serve` and `ClientFetchProtocol`              |

## Define and exercise the operation

1. Share a contract for each procedure. Validate inputs and outputs with Zod. Use `subscription` for streamed values.
2. Group contracts in a domain. Bind handlers with `procedure` on the backend. Keep server resources out of the domain.
3. Construct the client from the same domain and a protocol. Pass one argument tuple per selected operation.

```ts
import {backend, contract, domain, procedure} from "@mrpc/rpc";
import z from "zod";

const count = contract({input: z.string(), output: z.number()});
const text = domain("Text", {count});
const server = backend(text, {
    count: procedure(count, ({input}) => input.length),
});

const result = await server.query(undefined, {count: ["hello"]});
```

Verify `result.count === 5` and test validation failures. Check the [subscription example](../../../packages/mrpc/rpc/doc/quick-start.md)
for streams. Exercise client behavior with an isolated test protocol. Test fetch serialization and transport
errors separately. Keep framework test fixtures private. Use integration tests for real HTTP.

## Connect the application

- For a React client of the flat domain above, create `const useCount = createQuery(api, {count: []})`
  outside the component. Inside it, call `useCount({count: ["hello"]})`. Each hook shares one result.
  Create separate hooks for independent queries. Test initial suspension, refresh and errors.
- In the HTTP unit, export `rpc.serve(server, () => undefined)` from the route's `@post.mts` for this
  context-free example. For contextual procedures build the context from the request.
  Keep input validation free of side effects because the unit validates before execution and procedures
  validate again. Check the decoded error even when HTTP status is 200.
- `RPCUnit.serve` does not support subscriptions. Verify transport support before exposing a stream.
  Check `api show RPCUnit.serve` and `api show createQuery` against the installed revision.
