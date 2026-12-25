# Runtime and resources

- Start an application with `main` from `@typesec/runtime`. If the package exports a unit, start it with
  [`unit run`](../skills/typesec-unit/SKILL.md#run-the-unit), which calls `main`. Reach the shared controller through `runtime()` and
  the controller of the active task through `use()`.
- An abort does not pass from a parent controller to its children. Read `runtime().signal` in work that must stop
  on `SIGINT` or `SIGTERM`.
- Do not read `process.env.NODE_ENV` directly. Use `getNodeEnv()` from `@typesec/runtime`.
- Anything that must be released implements `Symbol.dispose` or `Symbol.asyncDispose`. `run`
  disposes of what a task returns; register other resources on the controller with `use`, `adopt` or `defer`.
- `using` and `await using` bindings may exist only to trigger disposal at scope exit. Prefix a binding
  that is never read with `_` and keep the rest descriptive: `await using _closing = ...`. TypeScript
  exempts `_`-prefixed names from its unused-local hint (`TS6133`), which VS Code shows even with
  `noUnusedLocals` off. Configure `no-unused-vars` with `ignoreUsingDeclarations: true`, retaining
  unused-variable checks for ordinary declarations.
