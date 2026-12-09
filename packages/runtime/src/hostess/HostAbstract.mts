import {setImmediate, setTimeout} from "node:timers/promises";

import {ApplicationException, assert, AssertionException} from "@typesec/the";

import type {MainController} from "../index.mts";
import {logger} from "../logger.mts";

export abstract class HostAbstract extends AsyncDisposableStack {
    readonly #runtimeTerminateQueue: MainController[] = [];

    readonly #abortable: AbortController[] = [];

    public readonly disposeTimeout = 5000;

    constructor() {
        super();
        this.watch();
    }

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

    public close(code: number, reason?: unknown) {
        if (code > 0) {
            logger.error("exit(%d)", code, reason);

            return this.terminate(code);
        }
    }

    /**
     * Close application
     */
    public abstract release(runtime: MainController): Promise<void>;

    /**
     * Host terminate function
     *
     * @param code number
     */
    protected abstract terminate(code: number): void;

    /**
     * Watch lifecycle, signals and other important things
     */
    protected abstract watch(): void;

    async #terminate(): Promise<void> {
        try {
            const ac = new AbortController();
            const timeout = setTimeout(this.disposeTimeout, new AssertionException("Cleanup timeout"), ac).then(
                Promise.reject,
            );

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
                new ApplicationException(`Unexpected errors ${errors.length} of ${result.length}`, {cause: errors[0]}),
            );

            this.close(0);
        } catch (reason) {
            this.close(1, reason);
        }
    }
}
