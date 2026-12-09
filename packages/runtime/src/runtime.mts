import type {Task, TaskResult} from "@typesec/the";

import {MainController} from "./controller/MainController.mts";

export const runtime = MainController.useStore();

export async function main<A extends unknown[], R extends TaskResult, T extends Task<A, R>>(
    fn: T,
    ...args: A
): Promise<void> {
    await runtime.run(fn, ...args);

    return runtime.release();
}
