import type {TaskResult} from "@typesec/the";

import {UnitAbstract} from "../../UnitAbstract.mts";
import type {EnvironmentMap} from "../interfaces.mts";
import type {PathIndexer} from "./indexer/PathIndexer.mts";
import type {RunningContext} from "./interfaces.mts";

/**
 * The meta of a runnable unit: an indexer for its modules and its environment entries.
 *
 * @category unit
 * @see RunnableAbstract
 */
export type RunnableMeta = {
    indexer: PathIndexer;
    environment: EnvironmentMap;
};

/**
 * Stores the meta of a unit that can run as a task.
 * Extend this class and implement `run` to define a kind of runnable unit.
 * If the unit only describes something and does not run, extend `UnitAbstract`.
 *
 * @category unit
 * @see UnitAbstract
 */
export abstract class RunnableAbstract<T extends RunnableMeta> extends UnitAbstract<T> {
    /**
     * Starts the unit and returns a promise of its result.
     *
     * @category unit
     */
    public abstract run(context: RunningContext): Promise<TaskResult>;
}
