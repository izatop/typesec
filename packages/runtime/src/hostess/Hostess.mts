import {Ref} from "@typesec/the/async";
import {ctor} from "@typesec/the/classes";

import {GenerationController} from "../controller/GenerationController.mts";
import {type NodeEnv, NodeEnvSchema} from "../schema.mts";

@ctor.satisfies<HostessConstructor>()
export class Hostess {
    static #instance: Hostess;

    readonly #env: NodeEnv;
    readonly #disposing: GenerationController[] = [];

    #serial: number = 0;
    #current = new Ref(() => new GenerationController(this));

    private constructor() {
        this.#env = NodeEnvSchema.parse(process.env.NODE_ENV);
    }

    public get env(): NodeEnv {
        return this.#env;
    }

    public get serial(): number {
        return this.#serial;
    }

    public get generation(): GenerationController {
        return this.#current.ensure();
    }

    public static getStore(): Hostess {
        if (!this.#instance) {
            this.#instance = new this();
        }

        return this.#instance;
    }

    public static finalize(): Promise<void> {
        return Promise.resolve();
    }

    public static increment(): void {
        const store = this.getStore();
        store.#createNextGeneration();
    }

    #createNextGeneration(): void {
        this.#disposing.push(this.#current.ensure());

        this.#serial++;
        this.#current.replace(new GenerationController(this));
    }
}
