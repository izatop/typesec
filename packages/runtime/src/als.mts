import {AsyncLocalStorage} from "node:async_hooks";

import type {TaskController} from "./controller/TaskController.mts";

/**
 * Stores the active task controller across asynchronous calls.
 *
 * @category runtime
 */
export const als = new AsyncLocalStorage<TaskController>({
    name: "TaskController",
});
