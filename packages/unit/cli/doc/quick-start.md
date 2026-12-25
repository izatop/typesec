## Quick start

The command `unit run` starts the unit of a workspace package. This example runs the package `@app/web`.

1. Add `"@unit/cli": "workspace:*"` to `devDependencies` in the root `package.json`. Then run `bun install`.
2. Create the [route indexer](../../web/doc/advanced-usage.md#share-a-request-pipeline-across-routes)
   in `src/routes/@indexer.mts`. Export one runnable unit from the package entry point `src/web.mts`.

    ```ts
    import {unit} from "@typesec/unit";
    import {WebUnit} from "@unit/web";

    import indexer from "./routes/@indexer.mjs";

    export const web = unit(WebUnit, {indexer});
    ```

3. Run the unit from any directory of the workspace. `NODE_ENV` is required:

    ```sh
    NODE_ENV=development bun unit run @app/web
    ```

The command finds the package by its name in the `workspaces` of the nearest root `package.json`.
It does not search the dependencies in `node_modules`.
The entry point comes from `exports`. Without `exports`, it comes from `module` or `main`.
The name of the export does not matter, but the entry point must export exactly one runnable unit.

The unit receives its manifest, its absolute package directory and the resolved environment in `context.env`.
The CLI applies [optional overrides](../../unit/doc/advanced-usage.md#resolve-environment-variables)
before calling `run`. Set [LISTEN](../../web/doc/advanced-usage.md#select-the-listening-address) to select a TCP
address or a Unix socket, for example `LISTEN=127.0.0.1:8080 NODE_ENV=development bun unit run @app/web`.
The working directory does not change. Thus Bun loads `.env` files from the directory where you run the command.

### Shutdown

On `SIGINT` or `SIGTERM`, the command disposes of the task controller of the unit and waits until `run` ends.
In a [custom unit](../../unit/doc/advanced-usage.md#define-a-runnable-unit), register cleanup with `use().defer`.
Use `await watch()` or `return heartbeat().watch(null)` from `@typesec/runtime` to wait for disposal.
If the unit fails, the command logs the error and exits with code 1.
In the `test` environment, the runtime does not handle signals and does not set the exit code after a failure.
