import type {Constructor, Rec} from "@typesec/the";

import type {NodeEnv} from "../schema.mts";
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
export type HostMap = Rec<NodeEnv, Constructor<HostAbstract>>;

/**
 * Creates the lifecycle host for the given environment.
 *
 * @category runtime
 */
export function createHost(env: NodeEnv): HostAbstract {
    const map: HostMap = {
        development: DevelopmentHost,
        production: ProductionHost,
        stage: StageHost,
        test: TestHost,
    };

    return new map[env]();
}
