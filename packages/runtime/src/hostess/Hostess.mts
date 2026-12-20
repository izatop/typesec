import {Ref} from "@typesec/the/async";
import {ctor} from "@typesec/the/classes";

import {RuntimeController} from "../controller/RuntimeController.mts";
import {Dispatcher} from "../Dispatcher.mjs";
import type {HostAbstract} from "./HostAbstract.mts";
import {RuntimeReleaseController} from "./RuntimeReleaseController.mts";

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
    readonly #terminator: RuntimeReleaseController;

    private constructor() {
        super();
        this.#terminator = new RuntimeReleaseController(this);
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
     * The promise resolves after the announcement. Host release runs separately.
     *
     * @category runtime
     */
    public static increment(): Promise<void> {
        const store = this.use();

        return store.#createNextGeneration();
    }

    async #createNextGeneration(): Promise<void> {
        const {RuntimeController} = await import("../controller/RuntimeController.mjs");
        this.#terminator.enqueue(this.runtime.getHost());

        this.#serial++;
        this.#runtime.replace(RuntimeController.use());
        this.fire("serial.next", this.serial);
    }
}
