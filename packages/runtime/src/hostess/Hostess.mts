import {ApplicationException, assert, Dispatcher} from "@typesec/the";
import {DeadlineTimeout, DeferredBatch, Ref} from "@typesec/the/async";
import {ctor} from "@typesec/the/classes";

import {RuntimeController} from "../controller/RuntimeController.mts";
import {logger} from "../logger.mts";
import type {HostAbstract} from "./HostAbstract.mts";

/**
 * Maps generation and shutdown events to the argument types for their listeners.
 *
 * @category runtime
 */
export type HostessEventMap = {
    "serial.next": [serial: number];
    "termination.enqueue": [runtime: HostAbstract];
    "termination.terminate": [queueSize: number];
    "termination.release": [errors: unknown[]];
};

@ctor.satisfies<HostessConstructor>()
/**
 * Tracks runtime generations and releases previous hosts in batches.
 *
 * @category runtime
 */
export class Hostess extends Dispatcher<HostessEventMap> {
    static #instance: Hostess;

    #serial: number = 0;

    readonly #runtime = new Ref(() => RuntimeController.use());
    readonly #terminations: DeferredBatch<HostAbstract>;
    readonly #terminationTimeout = 5000;

    private constructor() {
        super();
        this.#terminations = new DeferredBatch(this.#release);
    }

    /**
     * Returns the current generation number.
     * The first generation has number zero.
     *
     * @category runtime
     */
    public get serial(): number {
        return this.#serial;
    }

    /**
     * Returns the main controller for the current generation.
     *
     * @category runtime
     */
    public get runtime(): RuntimeController {
        return this.#runtime.ensure();
    }

    /**
     * Returns the shared host manager.
     * The first call creates the manager.
     *
     * @category runtime
     */
    public static use(): Hostess {
        if (!this.#instance) {
            this.#instance = new this();
        }

        return this.#instance;
    }

    /**
     * Adds the current host to the release queue and announces the next generation.
     *
     * @category runtime
     */
    public static increment(): void {
        const store = this.use();
        store.#createNextGeneration();
    }

    #createNextGeneration(): void {
        const prev = this.runtime.getHost();
        this.#terminations.enqueue(prev);
        this.fire("termination.enqueue", prev);

        this.#serial++;
        this.#runtime.replace(RuntimeController.use());
        this.fire("serial.next", this.serial);
    }

    #release = async (queue: readonly HostAbstract[]): Promise<void> => {
        this.fire("termination.terminate", queue.length);

        try {
            const ops: Promise<void>[] = [];
            const tc = new DeadlineTimeout(this.#terminationTimeout);
            for (const host of queue) {
                ops.push(host.release());
            }

            const errors: unknown[] = [];
            const allSettled = await tc.allSettled(ops);
            for (const row of allSettled) {
                if (row.status === "rejected") {
                    errors.push(row.reason);
                    logger.error(row.reason);
                }
            }

            this.fire("termination.release", errors);

            assert(
                errors.length === 0,
                new ApplicationException(`Failed to release ${errors.length} of ${allSettled.length} queued runtimes`, {
                    cause: errors[0],
                }),
            );

            logger.info("Released %d generations", allSettled.length);
        } catch (reason) {
            const host = this.runtime.getHost();

            return host.close(1, reason);
        }
    };
}
