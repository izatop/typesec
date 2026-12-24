# Architecture and types

- Keep a package focused on one responsibility. Use public entry points across packages. Keep dependencies
  acyclic and explicit in the owning package manifest. Keep business logic independent of transport and startup.
- Share schemas and contracts between callers and implementations. Validate unknown input at the boundary.
  Infer types from the source of truth. Narrow unknown values with guards instead of hiding errors with casts.
- Assign each resource one owner. Define its lifetime, cancellation and cleanup before sharing it.
- Use [runtime](../skills/typesec-runtime/SKILL.md) for application tasks,
  [pipe](../skills/typesec-pipe/SKILL.md) for typed flows and [MRPC](../skills/typesec-mrpc/SKILL.md)
  for remote calls. Use only symbols with a public import in the pinned checkout.

## Validation and RPC

- Validate at the boundary with Zod. For a multi-step flow use `@typesec/pipe`: `pipeline`, `schema`,
  `refine`, `match`, `transitions`.
- Typed RPC goes through `@mrpc/rpc`: one `contract` per procedure, a `domain` of contracts, a
  `backend` on the server and a `client` on the caller. Use `@mrpc/react` for React hooks and `@mrpc/unit`
  for HTTP routes. Keep both adapters out of shared contracts.
