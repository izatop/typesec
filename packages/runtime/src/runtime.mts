import {als} from "./als.mts";
import {MainController} from "./controller/MainController.mts";
import type {TaskController} from "./controller/TaskController.mts";
import {Hostess} from "./hostess/Hostess.mts";
import type {NodeEnv} from "./schema.mts";

export const RuntimeProps = {
    get env(): NodeEnv {
        return Hostess.getStore().env;
    },
    get main(): MainController {
        return MainController.singletone();
    },
    use(): TaskController {
        return als.getStore() ?? this.main;
    },
} as const;

export const runtime = Object.assign(() => RuntimeProps.main, RuntimeProps);

export const main = RuntimeProps.main;
