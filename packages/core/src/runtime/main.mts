import {assert} from "@typesec/the/assert";
import {isAsyncDisposable, isDisposable, toAsyncDisposable} from "@typesec/the/disposable";
import {identify} from "@typesec/the/object";
import {get} from "radash";

import {AsyncLock} from "../lib/index.mjs";
import {registration} from "../service/registration.mjs";
import {tracer} from "../tracer.mjs";
import {store} from "./controller/hmr.mjs";
import {lifecycle} from "./controller/index.mjs";
import {dispose} from "./dispose.mjs";
import {exit} from "./exit.mjs";
import type {MainReturns, MainTask} from "./interfaces.mjs";

/** Releases the task result. If the root owns the result, `lifecycle.release` prevents a second release. */
function release(result: MainReturns): Promise<void> {
    const owned = (isDisposable(result) || isAsyncDisposable(result)) && lifecycle.settled(result) !== undefined;

    return owned ? lifecycle.release(result) : dispose(result);
}

/**
 * Runs the entry task and manages process shutdown.
 * Call `main` only once.
 *
 * Before the task starts, the root waits for all services with `lazy: false`.
 * If a service fails, the process exits with code 1.
 * If a signal closes the root during this wait, the process exits with code 0.
 * A hot reload during the wait returns `undefined`.
 * In these cases, the task does not start.
 *
 * The runtime releases the task result before it closes the root.
 * The result can still use the resources of the root during cleanup.
 * Do not wait for the root to close inside the cleanup function for the result.
 * If another controller owns the result, that controller also releases it.
 *
 * The runtime waits for root cleanup and records the outcome.
 * The process exits with code 0 on success or code 1 on failure.
 * After a hot reload, a successful previous generation returns `undefined`.
 * The new generation continues in the same process.
 *
 * @category runtime
 * @example main(fn.arrow("cli", () => runApplication(path)))
 */
export async function main(task: MainTask): Promise<Timer | undefined> {
    lifecycle.signal.throwIfAborted();
    assert(!AsyncLock.has(lifecycle), "main(): already called");

    return AsyncLock.acquire(lifecycle, async () => {
        const name = get(task, "meta.name") ?? identify(task);

        try {
            tracer.info("await %s()", name);
            await using _closing = toAsyncDisposable(lifecycle.close);

            // A signal or reload that closes the lifecycle during the warmup ends the entrypoint without its task; the
            // builds it interrupted are not the entrypoint's failure.
            await registration.warmup?.().catch((reason: unknown) => {
                if (lifecycle.isRunning()) throw reason;
            });

            if (lifecycle.isRunning()) await lifecycle.run(async () => release(await task()));
        } catch (reason) {
            tracer.error(reason);

            return exit(1, reason);
        }

        // A reload has already published a newer lifecycle, which now owns the process.
        if (store.lifecycle !== lifecycle) {
            tracer.info("%s(): replaced by a reload", name);

            return undefined;
        }

        return exit(0);
    });
}
