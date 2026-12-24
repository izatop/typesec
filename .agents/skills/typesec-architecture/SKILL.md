---
name: typesec-architecture
description: Use when designing or reviewing TypeSec package boundaries, dependency direction, public APIs or ownership across application components.
---

# Design package boundaries

Read the [architecture rules](../../rules/architecture.md).
Trace a representative request from input to result and cleanup before introducing a new boundary.

1. Locate the existing owner of each decision. Keep a private helper local until a second responsibility
   needs a stable contract. Use the smallest change that keeps ownership clear.
2. Define input, output and failure behavior at the boundary. Share schemas and derive types from them.
   Pass validated values into domain code. Keep HTTP, database connections and startup outside shared contracts.
3. Point callers and handlers at the shared contract. Inspect imports, workspace dependencies and project
   references for cycles. Declare dependencies where they are used. Never import another package's private source.
4. Expose the smallest usable API through the package exports. Export types needed to describe public signatures.
   Preserve published names as deprecated aliases when renaming them.

For large MRPC domains, follow the [namespace layout](../typesec-mrpc/SKILL.md#organize-the-domain-first)
before adding contracts. Check that the client and backend retain the same paths.

For example, a text service can share a string-to-number [contract](../typesec-mrpc/SKILL.md).
The server calls a pure length function. The client imports the domain and selects a transport.
Only the application owns the server lifetime. Importing the domain must not start the server.

Check that a consumer can import the contract without server dependencies. Verify the import with
`api show` against the project index, run type checks and exercise success and failure through public operations.
For changes to exported contracts, follow the [public API rules](../../rules/public-api.md).
