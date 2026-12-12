import type {Constructor, Rec} from "@typesec/the";

import type {TaskController} from "../controller/TaskController.mjs";
import {getNodeEnv, type NodeEnv} from "../schema.mts";
import {DevelopmentHost} from "./host/DevelopmentHost.mts";
import {ProductionHost} from "./host/ProductionHost.mts";
import {StageHost} from "./host/StageHost.mts";
import {TestHost} from "./host/TestHost.mts";
import type {HostAbstract} from "./HostAbstract.mts";

/**
 * Maps each supported NODE_ENV value to its host constructor.
 *
 * @category runtime
 */
export type HostMap = Rec<NodeEnv, Constructor<HostAbstract, [TaskController]>>;

/**
 * Creates the lifecycle host for the given environment.
 *
 * @category runtime
 */
export function createHost(runtime: TaskController, env?: NodeEnv): HostAbstract {
    env ??= getNodeEnv();

    const map: HostMap = {
        development: DevelopmentHost,
        production: ProductionHost,
        stage: StageHost,
        test: TestHost,
    };

    return new map[env](runtime);
}
