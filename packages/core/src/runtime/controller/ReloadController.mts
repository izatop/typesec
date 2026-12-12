import {assert} from "@typesec/the";

import {type IReloadController, store} from "./hmr.mjs";
import type {RuntimeController} from "./RuntimeController.mjs";

/**
 * Tracks errors from earlier generations.
 * A later shutdown includes these errors in its result without a second trace or error report.
 *
 * @category runtime
 * @internal
 */
export const relayed = new WeakSet<object>();

/**
 * Coordinates runtime generations during hot reload.
 * The new controller becomes active before the previous controller closes.
 *
 * @category runtime
 */
export class ReloadController implements IReloadController {
    private constructor() {}

    /**
     * Returns the number of hot reloads in this process.
     *
     * @category runtime
     */
    public get reloadCount(): number {
        return store.reloadCount;
    }

    /**
     * Returns the current root controller.
     * During cleanup of the previous generation, this property already refers to the new root.
     *
     * @category runtime
     */
    public get lifecycle(): RuntimeController {
        assert(store.lifecycle, "No lifecycle found");

        return store.lifecycle;
    }

    /**
     * Publishes the new root and starts cleanup of the previous root.
     * The new root waits for that cleanup when it closes.
     *
     * @category runtime
     */
    public static watch(lifecycle: RuntimeController): IReloadController {
        const previous = store.lifecycle;
        store.reloadCount += previous ? 1 : 0;
        store.lifecycle = lifecycle;
        globalThis.ReloadController = new this();

        // The new generation is published first, so the old one's abort listeners see it. The old close drains in the
        // background, and the new root's closure ends with its outcome, not the old root, so terminal shutdown waits for
        // it and a failure reaches every later generation's close, marked so it is not routed a second time.
        if (previous) {
            const drained = previous.close().catch((error: unknown) => {
                if (error instanceof Object) relayed.add(error);

                throw error;
            });

            drained.catch(() => undefined);
            lifecycle.defer(() => drained);
        }

        return globalThis.ReloadController;
    }
}
