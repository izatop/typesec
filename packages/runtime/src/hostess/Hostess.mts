import {Dispatcher} from "@typesec/the";
import {Ref} from "@typesec/the/async";
import {ctor} from "@typesec/the/classes";

import {type MainController} from "../index.mts";
import {runtime} from "../runtime.mjs";
import {type NodeEnv, NodeEnvSchema} from "../schema.mts";
import {createHost} from "./factory.mts";
import type {HostAbstract} from "./HostAbstract.mts";

@ctor.satisfies<HostessConstructor>()
/**
 * Manages the environment host and emits the next event when the runtime generation changes.
 *
 * @category runtime
 */
export class Hostess extends Dispatcher<{next: [serial: number]}> {
    static #instance: Hostess;

    readonly #env: NodeEnv;

    #serial: number = 0;
    readonly #current = new Ref(() => runtime);
    readonly #host: HostAbstract;

    private constructor() {
        super();
        this.#env = NodeEnvSchema.parse(process.env.NODE_ENV);
        this.#host = createHost(this.#env);
    }

    /**
     * Returns the validated NODE_ENV value used to choose the host.
     *
     * @category runtime
     */
    public get env(): NodeEnv {
        return this.#env;
    }

    /**
     * Returns the current generation number, starting at zero.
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
    public get controller(): MainController {
        return this.#current.ensure();
    }

    /**
     * Returns the lifecycle host selected for this environment.
     *
     * @category runtime
     */
    public get host(): HostAbstract {
        return this.#host;
    }

    /**
     * Returns the shared host manager, creating it on first use.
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
     * Queues the current controller for release and announces the next runtime generation.
     *
     * @category runtime
     */
    public static increment(): void {
        const store = this.use();
        store.#createNextGeneration();
    }

    #createNextGeneration(): void {
        this.#serial++;
        this.#host.enqueueRuntimeTerminate(this.controller);
        this.#current.replace(runtime);
        this.fire("next", this.serial);
    }
}
