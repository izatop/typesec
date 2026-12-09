import type {Task, TaskResult} from "@typesec/the";

import {MainController} from "./controller/MainController.mts";

/**
 * The shared root controller for running tasks and accessing the current task context.
 *
 * @category runtime
 */
export const runtime = MainController.useStore();

/**
 * Runs the entry task with the supplied arguments and releases the runtime through its host once the task succeeds.
 *
 * @category runtime
 */
export async function main<A extends unknown[], R extends TaskResult, T extends Task<A, R>>(
    fn: T,
    ...args: A
): Promise<void> {
    await runtime.run(fn, ...args);

    return runtime.release();
}
