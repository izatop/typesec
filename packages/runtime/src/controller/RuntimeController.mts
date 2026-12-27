import {ApplicationException, assert, isCausedBy, type Task, type TaskResult} from "@typesec/the";
import {Ref} from "@typesec/the/async";

import {als} from "../als.mts";
import {createHost} from "../hostess/factory.mts";
import type {HostAbstract, HostOptions} from "../hostess/HostAbstract.mts";
import type {NodeEnv} from "../schema.mts";
import {TaskController} from "./TaskController.mts";

/**
 * Runs the entry task and manages the host for the selected environment.
 *
 * @category runtime
 */
export class RuntimeController extends TaskController {
    static #instance = new Ref<RuntimeController>(() => new this());

    readonly #host: HostAbstract;

    protected constructor(env?: NodeEnv) {
        super(undefined, "Runtime");
        this.#host = createHost(this, env);
    }

    /**
     * Returns the shared runtime controller.
     * The first call creates the controller.
     *
     * @category runtime
     */
    public static use(): RuntimeController {
        return this.#instance.ensure();
    }

    /**
     * Starts the host and runs the entry task in the runtime context.
     * The host logs code zero on success or one on failure and releases the runtime.
     * After a failure, the host also terminates the process.
     * If an abort of the runtime caused the failure, the host logs code zero.
     *
     * @category runtime
     */
    public static async start<R extends TaskResult>(main: Task<[], R>, options?: HostOptions): Promise<void> {
        assert(!als.getStore(), new ApplicationException("Runtime has been already started"));
        const runtime = this.#instance.ensure();

        await runtime.with(async () => {
            const host = runtime.getHost();

            try {
                host.watch(options);
                await runtime.run(main);
                await host.close(0, "Finish working");
            } catch (cause) {
                if (runtime.signal.aborted && isCausedBy(cause, runtime.signal.reason)) {
                    await host.close(0, "Interrupted");

                    return;
                }

                await host.close(1, new ApplicationException("Unexpected error", {cause}));
            }
        });
    }

    /**
     * Returns the host that controls shutdown for this runtime.
     *
     * @category runtime
     */
    public getHost(): HostAbstract {
        return this.#host;
    }
}
