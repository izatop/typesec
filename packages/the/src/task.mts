import {dispose} from "./disposable.mts";
import {is} from "./fn.mts";
import type {DisposableList, Fn, MaybeThenable} from "./type.mts";

/**
 * A disposable resource from a task.
 * If the task requires no cleanup, it can return `null` or `undefined`.
 *
 * @category async
 */
export type TaskResult = DisposableList | null | undefined;

/**
 * A synchronous or asynchronous task with the argument tuple `A`.
 * The result specifies the resource for cleanup.
 *
 * @category async
 */
export type Task<A extends unknown[], R extends TaskResult> = Fn<A, MaybeThenable<R>>;

/**
 * The argument tuple for `task.run` or a function that supplies the tuple on demand.
 *
 * @category async
 */
export type TaskArgsResolver<A extends unknown[]> = A | Fn<[], A>;

function getTaskArgs<A extends unknown[]>(args?: TaskArgsResolver<A>): A {
    return Array.isArray(args) ? args : is(args, "function") ? args() : ([] as unknown as A);
}

/**
 * Waits for the task to finish.
 * The function completes resource cleanup before it returns the task result.
 *
 * @category async
 * @example await task.run(openResource, () => [path])
 */
async function run<R extends TaskResult>(task: Task<never[], R>): Promise<R>;
async function run<A extends unknown[], R extends TaskResult>(task: Task<A, R>, args: TaskArgsResolver<A>): Promise<R>;
async function run<R extends TaskResult>(task: Task<any, R>, args?: TaskArgsResolver<any>): Promise<R> {
    const result = await task(...getTaskArgs(args));
    await dispose(result);

    return result;
}

/**
 * Returns an object with the status and the value or reason for rejection.
 *
 * @category async
 */
async function settle<T>(pending: Promise<T>): Promise<PromiseSettledResult<T>> {
    try {
        const value = await pending;

        return {status: "fulfilled", value};
    } catch (reason) {
        return {status: "rejected", reason};
    }
}

/**
 * Waits for a promise and ignores both the result and any rejection.
 *
 * @category async
 */
async function tolerant(pending: Promise<unknown>): Promise<void> {
    await settle(pending);
}

/**
 * Calls `Promise.all` and keeps the type of each tuple element.
 *
 * @category async
 */
async function all<T extends readonly unknown[] | []>(values: T): Promise<{-readonly [P in keyof T]: Awaited<T[P]>}> {
    return Promise.all(values);
}

/**
 * Runs tasks with automatic resource cleanup.
 * The functions also handle promise results, rejections and typed tuples.
 *
 * @category async
 */
export const task = {
    all,
    tolerant,
    settle,
    run,
};
