## Quick start

The command `cli/unit` starts the unit of a workspace package. This example runs the package `@app/web`.

1. Run `bun typesec sync`. It adds `@unit/cli` to `dependencies` in the root `package.json`, links `cli` to
   `vendor/typesec/cli` and installs the packages. Commit the link.
2. Create the [route indexer](../../web/doc/advanced-usage.md#share-a-request-pipeline-across-routes)
   in `src/routes/@indexer.mts`. Export one runnable unit from the package entry point `src/web.mts`.

    ```ts
    import {unit} from "@typesec/unit";
    import {WebUnit} from "@unit/web";

    import indexer from "./routes/@indexer.mjs";

    export const web = unit(WebUnit, {indexer});
    ```

3. Run the unit from the root of the workspace. `NODE_ENV` is required:

    ```sh
    NODE_ENV=development bun cli/unit @app/web
    ```

The command finds the package by its name in the `workspaces` of the nearest root `package.json`.
It does not search the dependencies in `node_modules`.
The entry point comes from `exports`. Without `exports`, it comes from `module` or `main`.
The name of the export does not matter, but the entry point must export exactly one runnable unit.

The unit receives its manifest, its absolute package directory and the resolved environment in `context.env`.
The CLI applies [optional overrides](../../unit/doc/advanced-usage.md#resolve-environment-variables)
before calling `run`. Set [LISTEN](../../web/doc/advanced-usage.md#select-the-listening-address) to select a TCP
address or a Unix socket, for example `LISTEN=127.0.0.1:8080 NODE_ENV=development bun cli/unit @app/web`.
The working directory does not change. Thus Bun loads `.env` files from the directory where you run the command.

### Pass flags to Bun

Put Bun flags before the path. The command runs in the same process, so the flags apply to the unit:

```sh
NODE_ENV=development bun --hot --no-env-file cli/unit @app/web
```

### Shutdown

On `SIGINT` or `SIGTERM`, the runtime aborts the task of the unit. The command waits until `run` ends and then disposes of the task.
In a [custom unit](../../unit/doc/advanced-usage.md#define-a-runnable-unit), register cleanup with `use().defer`.
Use `await watch()` or `return heartbeat().watch(null)` from `@typesec/runtime` to wait for the signal.
The process has 60 seconds to end after the signal. Then the command exits with code 1. To change the time:

```sh
SHUTDOWN_TIMEOUT=50s bun cli/unit @app/worker
bun cli/unit --shutdown-timeout 50s @app/worker
```

Use `ms`, `s`, `m` or `h`. Put the flag before the package name. The command uses the first value that is present:

1. The flag `--shutdown-timeout`.
2. `SHUTDOWN_TIMEOUT` in `meta.environment` of the unit. A string there hides the variable of the container.
3. The variable `SHUTDOWN_TIMEOUT` of the process.
4. The default in the [schema of the unit](../../unit/doc/advanced-usage.md#validate-environment-variables).
5. 60 seconds.

Set a time shorter than the grace period of the container, for example `50s` for `stop_grace_period: 60s`.

If the unit fails, the command logs the error and exits with code 1. If the unit leaves a timer, connection or
server open, the command exits with code 2 [five seconds after the release](../../../../README.md#exit).
In the `test` environment, the runtime does not handle signals and does not set the exit code after a failure.
