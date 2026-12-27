import type {TaskResult} from "@typesec/the";

import {UnitAbstract, type UnitEnv, type UnitMeta} from "../../UnitAbstract.mts";
import type {PathIndexer} from "./indexer/PathIndexer.mts";
import type {RunningContext} from "./interfaces.mts";

/**
 * Declares the module indexer required by a runnable unit.
 * The optional `environment` setting comes from `UnitMeta`.
 *
 * @category unit
 * @see RunnableAbstract
 */
export type RunnableMeta = {
    indexer: PathIndexer;
};

/**
 * Stores the meta of a unit that can run as a task.
 * Extend this class and implement `run` to define a kind of runnable unit.
 * Add class-specific settings to a type that extends `RunnableMeta`.
 * To declare variables, pass a schema through `super(meta, schema)` and its output type as `TEnv`.
 * Acquire resources in `run` so that importing the unit does not start the task.
 * If the unit only describes something and does not run, extend `UnitAbstract`.
 *
 * @category unit
 * @see UnitAbstract
 */
export abstract class RunnableAbstract<T extends RunnableMeta, TEnv extends UnitEnv = Bun.Env> extends UnitAbstract<
    T,
    T & UnitMeta,
    TEnv
> {
    /**
     * Starts the unit with the package information and environment supplied by the caller.
     * Resolve with a disposable resource, `null` or `undefined` when the task finishes.
     * Reject the promise if startup fails.
     *
     * @category unit
     */
    public abstract run(context: RunningContext<TEnv>): Promise<TaskResult>;
}
