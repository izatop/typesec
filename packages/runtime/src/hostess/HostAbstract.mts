import {setImmediate, setTimeout} from "node:timers/promises";

import {ApplicationException, assert, AssertionException} from "@typesec/the";

import type {MainController} from "../index.mts";
import {logger} from "../logger.mts";

/**
 * Coordinates batched runtime release and delegates failed shutdown to the environment host.
 *
 * @category runtime
 */
export abstract class HostAbstract extends AsyncDisposableStack {
    readonly #runtimeTerminateQueue: MainController[] = [];

    readonly #abortable: AbortController[] = [];

    /**
     * Time limit in milliseconds for a batch of runtime releases.
     *
     * @category runtime
     */
    public readonly disposeTimeout = 5000;

    constructor() {
        super();
        this.watch();
    }

    /**
     * Queues a runtime for release on the next event loop turn alongside other pending runtimes.
     *
     * @category runtime
     */
    public enqueueRuntimeTerminate(runtime: MainController): void {
        this.#abortable.splice(0).forEach((ac) => ac.abort());
        this.#runtimeTerminateQueue.push(runtime);

        const ac = new AbortController();
        this.#abortable.push(ac);

        setImmediate(null, ac).then(
            () => this.#terminate(),
            () => void 0,
        );
    }

    /**
     * Logs the reason and invokes host termination for a positive exit code.
     *
     * @category runtime
     */
    public close(code: number, reason?: unknown) {
        if (code > 0) {
            logger.error("Runtime shutdown failed with exit code %d", code, reason);

            return this.terminate(code);
        }
    }

    /**
     * Applies the environment’s release policy to the supplied runtime.
     *
     * @category runtime
     */
    public abstract release(runtime: MainController): Promise<void>;

    /**
     * Handles a termination request with the given process exit code.
     */
    protected abstract terminate(code: number): void;

    /**
     * Installs the lifecycle listeners for this environment.
     */
    protected abstract watch(): void;

    async #terminate(): Promise<void> {
        try {
            const ac = new AbortController();
            const timeout = setTimeout(
                this.disposeTimeout,
                new AssertionException("Timed out waiting for queued runtimes to release"),
                ac,
            ).then(Promise.reject);

            const ops: Promise<void>[] = [];
            for (const disposable of this.#runtimeTerminateQueue.splice(0)) {
                ops.push(this.release(disposable));
            }

            const pending = Promise.allSettled(ops);
            const result = await Promise.race([pending, timeout]);

            ac.abort();
            const errors: unknown[] = [];
            for (const row of result) {
                if (row.status === "rejected") {
                    errors.push(row.reason);
                    logger.error(row.reason);
                }
            }

            assert(
                errors.length === 0,
                new ApplicationException(`Failed to release ${errors.length} of ${result.length} queued runtimes`, {
                    cause: errors[0],
                }),
            );

            this.close(0);
        } catch (reason) {
            this.close(1, reason);
        }
    }
}
