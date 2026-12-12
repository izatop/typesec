import {assert} from "@typesec/the/assert";
import {toAsyncDisposable} from "@typesec/the/disposable";
import type {Prop} from "@typesec/the/type";

import {WeakSequence} from "../lib/WeakSequence.mts";
import {registration} from "../service/registration.mjs";
import {store} from "./controller/hmr.mjs";
import {RuntimeClosedException, RuntimeController} from "./controller/index.mjs";
import {lifecycle} from "./controller/index.mts";
import type {Task} from "./interfaces.mjs";

/**
 * A member of `RuntimeController` that `runtime` also provides.
 *
 * @category runtime
 */
export type RuntimePick<K extends keyof RuntimeController> = Prop<RuntimeController, K>;

/**
 * The runtime interface for mode checks, controller access and task execution.
 *
 * @category runtime
 */
export type Runtime = {
    use(): RuntimeController;
    readonly name: string;
    readonly lifecycle: RuntimeController;
    readonly controller: RuntimeController;
    readonly mode: RuntimePick<"mode">;
    readonly hmr: RuntimePick<"hmr">;
    isRunning: RuntimePick<"isRunning">;
    isTest: RuntimePick<"isTest">;
    isStage: RuntimePick<"isStage">;
    isDevelopment: RuntimePick<"isDevelopment">;
    isProduction: RuntimePick<"isProduction">;
    isNotProduction: RuntimePick<"isNotProduction">;
    enqueue: RuntimePick<"enqueue">;
    heartbeat: RuntimePick<"heartbeat">;
    abort: RuntimePick<"abort">;
    only: RuntimePick<"only">;
    wait: RuntimePick<"wait">;
    signal: AbortSignal;
    increment: () => number;
    run<R>(task: Task<R>, withContext?: RuntimeController): Promise<R>;
};

function use(): RuntimeController {
    return store.context.getStore() ?? RuntimeController.lifecycle;
}

/**
 * Provides runtime operations for the current asynchronous context.
 * Inside `runtime.run`, `AsyncLocalStorage` supplies the controller.
 * Outside that context, the runtime uses the root controller.
 *
 * @category runtime
 * @example if (runtime.isProduction()) ...
 */
export const runtime: Runtime = {
    /**
     * Returns the controller for the current asynchronous context.
     * Outside a task, the function returns the root controller.
     *
     * @category runtime
     */
    use,
    /**
     * The trace name from the working directory.
     *
     * @category runtime
     */
    get name() {
        return process.cwd().split("/").slice(3).join("_");
    },
    /**
     * Abort signal of the current controller.
     *
     * @category runtime
     */
    get signal() {
        return this.use().signal;
    },
    /**
     * The process-wide root controller.
     *
     * @category runtime
     */
    get lifecycle() {
        return lifecycle;
    },
    /**
     * The controller for the current async context.
     *
     * @category runtime
     */
    get controller() {
        return this.use();
    },
    /**
     * The run mode from `NODE_ENV`.
     *
     * @category runtime
     */
    get mode() {
        return this.controller.mode;
    },
    /**
     * Checks if the runtime has a request for hot module replacement.
     *
     * @category runtime
     */
    get hmr() {
        return this.controller.hmr;
    },
    /**
     * Checks if the current controller is still active.
     *
     * @category runtime
     */
    isRunning() {
        return this.controller.isRunning();
    },
    /**
     * Checks if the mode is `development`.
     *
     * @category runtime
     */
    isDevelopment() {
        return this.controller.isDevelopment();
    },
    /**
     * Checks if the mode is `production`.
     *
     * @category runtime
     */
    isProduction() {
        return this.controller.isProduction();
    },
    /**
     * Checks if the mode differs from `production`.
     *
     * @category runtime
     */
    isNotProduction() {
        return this.controller.isNotProduction();
    },
    /**
     * Checks if the mode is `test`.
     *
     * @category runtime
     */
    isTest() {
        return this.controller.isTest();
    },
    /**
     * Checks if the mode is `stage`.
     *
     * @category runtime
     */
    isStage() {
        return this.controller.isStage();
    },
    /**
     * Asserts the process runs in the given mode.
     *
     * @category runtime
     */
    only(mode) {
        return this.controller.only(mode);
    },
    /**
     * Sends the abort signal to the current controller and its children.
     *
     * @category runtime
     */
    abort(reason) {
        return this.controller.abort(reason);
    },
    /**
     * Links a controller to the abort signal of the current controller.
     *
     * @category runtime
     */
    enqueue(ctrl, throwIfAborted) {
        return this.controller.enqueue(ctrl, throwIfAborted);
    },
    /**
     * Waits for cancellation of the current controller.
     * Then the function starts cleanup.
     *
     * @category runtime
     */
    heartbeat(dispose) {
        return this.controller.heartbeat(dispose);
    },
    /**
     * Returns the next number in the runtime sequence.
     *
     * @category runtime
     */
    increment() {
        return WeakSequence.increment(RuntimeController);
    },
    /**
     * Waits for the specified time.
     * An abort signal ends the wait early.
     *
     * @category runtime
     */
    wait(ms) {
        return this.controller.wait(ms);
    },
    /**
     * Runs a task on the current controller or on a separate controller that you supply.
     * The current controller stays open.
     * Do not supply the current controller as an argument.
     * This would make the task wait for itself.
     *
     * If you supply a controller, the runtime closes it after success or failure and waits for cleanup.
     * A cleanup failure rejects the call.
     * If the task also fails, `SuppressedError.suppressed` contains the task error.
     * If shutdown has started, the call waits for cleanup and rejects with `RuntimeClosedException` without
     * starting the task.
     *
     * Outside a controller, the runtime first waits for all root services with `lazy: false`.
     * If any builds fail, the first failure in registration order prevents the task from starting.
     * Later calls fail until `unload` clears the failure.
     * Nested calls skip this wait so a factory cannot wait for its own result.
     *
     * @category runtime
     */
    async run(task, withContext) {
        assert(!withContext || withContext !== store.context.getStore(), "run(): cannot own the current controller");
        await using _closing = toAsyncDisposable(() => withContext?.close());

        // Warming up inside the tracked work keeps the closed check synchronous and makes closure wait for it; a
        // controller that began closing meanwhile refuses the task as it would have before the warmup.
        const controller = withContext ?? this.use();
        const warmup = store.context.getStore() ? undefined : registration.warmup;
        const work = warmup
            ? async () => {
                  await warmup();
                  assert(controller.isRunning(), () => new RuntimeClosedException(controller));

                  return task();
              }
            : task;

        return await controller.run(work);
    },
};
