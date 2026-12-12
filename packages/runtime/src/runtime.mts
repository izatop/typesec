import "./hostess.mjs";

import type {Task, TaskResult} from "@typesec/the";

import {als} from "./als.mts";
import {RuntimeController} from "./controller/RuntimeController.mts";
import type {TaskController} from "./index.mts";

/**
 * Runs the entry task without arguments.
 * The runtime asks the host to close after success or failure.
 *
 * @category runtime
 */
export async function main<R extends TaskResult, T extends Task<[], R>>(fn: T): Promise<void> {
    await RuntimeController.start(fn);
}

/**
 * Returns the active task controller.
 * Outside a task context, the function returns the shared runtime controller.
 *
 * @category runtime
 */
export function use(): TaskController {
    return als.getStore() ?? RuntimeController.use();
}

/**
 * Returns the shared runtime controller even inside a child task.
 *
 * @category runtime
 */
export function runtime(): RuntimeController {
    return RuntimeController.use();
}
