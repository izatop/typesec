# Bun in TypeSec projects

Use the Bun version pinned by the workspace. Run commands from the project root unless the task
requires a package directory. Check existing scripts before adding tooling.

## Commands

| Task                                                                  | Command                                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Install workspace dependencies                                        | `bun install`                                                             |
| Run a package script                                                  | `bun run <script>`                                                        |
| Run a standalone file                                                 | `bun <file.mts>`                                                          |
| Run a package executable                                              | Prefer the installed tool. Use `bunx <package> <args>` for a one-off CLI. |
| Start a [runnable unit](../skills/typesec-unit/SKILL.md#run-the-unit) | `NODE_ENV=development bun unit run @app/web`                              |
| Run unit tests                                                        | `bun test` with `bun:test`                                                |
| Run integration tests                                                 | `bun run test:integration`                                                |
| Check the workspace                                                   | `bun run check` runs `bun check -b -p packages`                           |
| Check a file and its imports                                          | Run `bun check src/index.mts` in a package without a `check` script.      |
| Build an entry point                                                  | `bun build <entry> --outdir dist`                                         |
| Check formatting and lint                                             | `bun fmt --check` and `bun run lint`                                      |

Use Bun in place of Node.js, ts-node, npm, yarn, pnpm and npx for these tasks. Keep the Bun lockfile
and workspace catalog. Follow the [dependency rules](dependencies.md) for package changes.
Use the shared [test layout](testing.md) instead of adding Jest or Vitest.

For a preflight check use `bun --check <file>`, `bun test --check` or `bun build --check <entry>`.
Run the full workspace check before completion. Keep the [incremental TypeScript scripts](workflow.md#type-checking)
available for development.

## Runtime and libraries

Search the project and TypeSec first. For Bun server code, prefer the built-in APIs when they meet the
requirement. Explain any missing capability before adding a dependency. Keep browser code and portable
libraries independent of Bun-only globals. Preserve existing integrations outside the task.

- Use `Bun.file` and `Bun.write` for ordinary file I/O. Use `node:fs/promises` when you need operations
  such as checking symbolic links or renaming files.
- Use `Bun.$` for shell commands and `Bun.spawn` for process control.
- Use `bun:sqlite` for SQLite, `Bun.sql` for PostgreSQL and `Bun.redis` for Redis.
  Use the built-in `WebSocket` client.
- Bun loads environment files by default. Avoid adding dotenv. With `unit run`, the working directory
  determines where Bun looks for these files. Validate configuration at the boundary. Read the mode
  through `getNodeEnv()` from `@typesec/runtime`.

## Web applications

Use [TypeSec units](../skills/typesec-unit/SKILL.md) for application servers. Choose `WebUnit` for file
routes, `SiteUnit` for site redirects and `RPCUnit` for MRPC endpoints. The unit owns the Bun server.
Export one runnable unit and let `unit run` call `main`. Keep server startup out of route modules.

Use `Bun.serve` when implementing a server directly, for example inside a custom unit. Prefer Bun's
HTML entry points and bundler for new frontend builds before adding Vite, webpack or esbuild.
For Bun HTML routes, link stylesheets and reference the browser entry with a module script.
Keep browser entry points separate from server modules.

Enable hot reload, HMR and browser console forwarding only in `development`.
Apply the [environment rules](environment.md) to staging, tests and production artifacts.
