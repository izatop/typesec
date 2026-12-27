import type {RuntimeController} from "../controller/RuntimeController.mts";
import type {NodeEnv} from "../schema.mts";

/**
 * Imports a separate `RuntimeController` whose shared instance uses the host of the given environment.
 * The task context stays common, so `use()` works inside its tasks. `runtime()` returns the runtime of the tests.
 */
export async function importRuntime(env: NodeEnv): Promise<typeof RuntimeController> {
    const module: typeof import("../controller/RuntimeController.mts") = await import(
        `../controller/RuntimeController.mts?test=${crypto.randomUUID()}`
    );
    const previous = process.env.NODE_ENV;

    try {
        process.env.NODE_ENV = env;
        module.RuntimeController.use();
    } finally {
        process.env.NODE_ENV = previous;
    }

    return module.RuntimeController;
}
