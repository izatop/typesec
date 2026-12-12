import {type Promisify} from "@typesec/the";
import type {Fn} from "@typesec/the/type";

/**
 * The return type of an entry task.
 * The task can return a disposable resource or no value.
 *
 * @category runtime
 */
export type MainReturns = Disposable | AsyncDisposable | undefined | null | void;

/**
 * A task that runs in the context of a controller.
 *
 * @category runtime
 */
export type Task<R> = Fn<[], Promisify<R>>;
/**
 * The entry task for `main`.
 *
 * @category runtime
 */
export type MainTask = Fn<[], Promisify<MainReturns>>;
