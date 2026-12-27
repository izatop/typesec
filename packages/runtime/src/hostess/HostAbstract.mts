import type {Optional} from "@typesec/the";
import {DeadlineTimeout} from "@typesec/the/async";
import type {TTLValue} from "@typesec/the/ttl";

import type {TaskController} from "../controller/TaskController.mjs";
import {logger} from "../logger.mjs";

/**
 * Settings that a host receives when the runtime starts.
 *
 * @category runtime
 * @see main
 */
export type HostOptions = {
    /**
     * Time from the exit signal to the end of the process, in milliseconds or as text such as `50s`.
     * The default is 60 seconds. The longest time is about 24 days.
     */
    readonly shutdownTimeout?: Optional<TTLValue>;
};

/**
 * Defines how a host monitors the runtime, releases resources and terminates the process.
 *
 * @category runtime
 */
export abstract class HostAbstract extends DisposableStack {
    readonly #closeTimeout = 5000;

    readonly #runtime: TaskController;

    constructor(runtime: TaskController) {
        super();
        this.#runtime = runtime;
    }

    protected get runtime(): TaskController {
        return this.#runtime;
    }

    /**
     * Logs the exit code and waits up to five seconds for release.
     * After a normal release, the host requests termination only if the code is greater than zero.
     * With code zero, the process ends when nothing keeps it alive.
     * If release fails or exceeds the time limit, the host requests termination with code 1.
     *
     * @category runtime
     */
    public async close(code: number, reason?: unknown): Promise<void> {
        if (code > 0) {
            logger.error("close(%d)", code, reason);
        } else {
            logger.info("close(%d, %s)", code, reason);
        }

        try {
            const tc = new DeadlineTimeout(this.#closeTimeout);
            await tc.race(this.release());
            if (code > 0) {
                this.terminate(code);
            }
        } catch (reason) {
            logger.error("Unexpected exception", reason);
            this.terminate(1);
        }
    }

    /**
     * Installs the lifecycle listeners for this environment.
     */
    public abstract watch(options?: HostOptions): void;

    /**
     * Releases the runtime according to the rules for this environment.
     *
     * @category runtime
     */
    public abstract release(): Promise<void>;

    /**
     * Handles a termination request with the given process exit code.
     */
    protected abstract terminate(code: number): void;
}
