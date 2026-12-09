import {Dispatcher} from "@typesec/the";
import {Ref} from "@typesec/the/async";
import {ctor} from "@typesec/the/classes";

import {type MainController} from "../index.mts";
import {runtime} from "../runtime.mjs";
import {type NodeEnv, NodeEnvSchema} from "../schema.mts";
import {createHost} from "./factory.mts";
import type {HostAbstract} from "./HostAbstract.mts";

@ctor.satisfies<HostessConstructor>()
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

    public get env(): NodeEnv {
        return this.#env;
    }

    public get serial(): number {
        return this.#serial;
    }

    public get controller(): MainController {
        return this.#current.ensure();
    }

    public get host(): HostAbstract {
        return this.#host;
    }

    public static use(): Hostess {
        if (!this.#instance) {
            this.#instance = new this();
        }

        return this.#instance;
    }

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
