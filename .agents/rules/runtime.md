# Runtime and resources

- Start an application with `main` from `@typesec/runtime`. If the package exports a unit, start it with
  [`cli/unit`](../skills/typesec-unit/SKILL.md#run-the-unit), which calls `main`. Reach the shared controller through `runtime()` and
  the controller of the active task through `use()`.
- An abort passes from a parent controller to its live children. Read `use().signal` in work that must stop
  on `SIGINT` or `SIGTERM`. Do not ignore a rejected `use().wait()` in a loop: the loop would block the process.
- Abort with a string or an `ApplicationException`. Do not call `spawn` or `run` in cleanup: they fail after an abort.
- Do not read `process.env.NODE_ENV` directly. Use `getNodeEnv()` from `@typesec/runtime`.
- Anything that must be released implements `Symbol.dispose` or `Symbol.asyncDispose`. `run`
  disposes of what a task returns; register other resources on the controller with `use`, `adopt` or `defer`.
- `using` and `await using` bindings may exist only to trigger disposal at scope exit. Prefix a binding
  that is never read with `_` and keep the rest descriptive: `await using _closing = ...`. TypeScript
  exempts `_`-prefixed names from its unused-local hint (`TS6133`), which VS Code shows even with
  `noUnusedLocals` off. Configure `no-unused-vars` with `ignoreUsingDeclarations: true`, retaining
  unused-variable checks for ordinary declarations.
