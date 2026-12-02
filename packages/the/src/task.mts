import {dispose} from "./disposable.mts";
import {is} from "./fn.mts";
import type {DisposableList, Fn, MaybeThenable} from "./type.mts";

export type TaskResult = DisposableList | null | undefined;
export type Task<A extends unknown[], R extends TaskResult> = Fn<A, MaybeThenable<R>>;
export type TaskArgsResolver<A extends unknown[]> = A | Fn<[], A>;

function getTaskArgs<A extends unknown[]>(args?: TaskArgsResolver<A>): A {
    return Array.isArray(args) ? args : is(args, "function") ? args() : ([] as unknown as A);
}

/**
 * Run task with disposable resources
 *
 * @param task
 */
async function run<R extends TaskResult>(task: Task<never[], R>): Promise<R>;
async function run<A extends unknown[], R extends TaskResult>(task: Task<A, R>, args: TaskArgsResolver<A>): Promise<R>;
async function run<R extends TaskResult>(task: Task<any, R>, args?: TaskArgsResolver<any>): Promise<R> {
    const result = await task(...getTaskArgs(args));
    await dispose(result);

    return result;
}

/**
 * Awaits a promise and reports the outcome instead of throwing.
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
 * Awaits a promise and swallows its rejection, for work whose failure must not propagate.
 * @category async
 */
async function tolerant(pending: Promise<unknown>): Promise<void> {
    await settle(pending);
}

/**
 * `Promise.all` that keeps the tuple shape of its input.
 * @category async
 */
async function all<T extends readonly unknown[] | []>(values: T): Promise<{-readonly [P in keyof T]: Awaited<T[P]>}> {
    return Promise.all(values);
}

/**
 * Promise helpers that keep tuple types and contain failures.
 * @category async
 */
export const task = {
    all,
    tolerant,
    settle,
    run,
};
