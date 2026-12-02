import {AsyncLocalStorage} from "node:async_hooks";

import type {TaskController} from "./controller/TaskController.mts";

export const als = new AsyncLocalStorage<TaskController>({
    name: "RuntimeALS",
});
