## Quick start

The command `unit run` starts the unit of a workspace package. This example runs the package `@app/web`.

1. Add `"@unit/cli": "workspace:*"` to `devDependencies` in the root `package.json`. Then run `bun install`.
2. Export one runnable unit from the entry point of the package:

    ```ts
    import {index, unit} from "@typesec/unit";
    import {WebUnit} from "@unit/web";

    export const web = unit(WebUnit, {indexer: index(import.meta), environment: {}});
    ```

3. Run the unit from any directory of the workspace. `NODE_ENV` is required:

    ```sh
    NODE_ENV=development bun unit run @app/web
    ```

The command finds the package by its name in the `workspaces` of the nearest root `package.json`.
It does not search the dependencies in `node_modules`.
The entry point comes from `exports`. Without `exports`, it comes from `module` or `main`.
The name of the export does not matter, but the entry point must export exactly one runnable unit.

The unit receives the content of its `package.json`, the absolute path of its package and the environment variables.
The working directory does not change. Thus Bun loads `.env` files from the directory where you run the command.

### Shutdown

On `SIGINT` or `SIGTERM`, the command disposes of the task controller of the unit and waits until `run` ends.
In a unit of your own, wait with `watch()` or `heartbeat()` from `@typesec/runtime` and register cleanup with `use().defer`.
If the unit fails, the command logs the error and exits with code 1.
In the `test` environment, the runtime does not handle signals and does not set the exit code after a failure.
