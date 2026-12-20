import {fn} from "./fn.mts";
import type {Fn, Promisify, Rec} from "./type.mts";

/**
 * Checks if an object or function has the `Symbol.asyncDispose` property.
 *
 * @category guard
 */
export function isAsyncDisposable(res: unknown): res is AsyncDisposable {
    return (fn.isInstance(res) || fn.is(res, "function")) && Reflect.has(res, Symbol.asyncDispose);
}

/**
 * Checks if an object or function has the `Symbol.dispose` property.
 *
 * @category guard
 */
export function isDisposable(res: unknown): res is Disposable {
    return (fn.isInstance(res) || fn.is(res, "function")) && Reflect.has(res, Symbol.dispose);
}

/**
 * Checks if an object or function has a `Symbol.dispose` or `Symbol.asyncDispose` property.
 *
 * @category guard
 */
export function isAnyDisposable(res: unknown): res is Disposable | AsyncDisposable {
    return isDisposable(res) || isAsyncDisposable(res);
}

/**
 * Makes a resource for `using` from a synchronous cleanup function.
 * The function receives the resource as `this`.
 * For asynchronous cleanup, use `toAsyncDisposable`.
 *
 * @category lib
 */
export function toDisposable(cleanup: Fn<[], void>): Disposable {
    return {[Symbol.dispose]: cleanup};
}

/**
 * Makes a resource for `await using`.
 * The cleanup function receives the resource as `this`.
 * Disposal waits for the result.
 *
 * @category lib
 */
export function toAsyncDisposable(cleanup: Fn<[], Promisify<void>>): AsyncDisposable {
    return {
        async [Symbol.asyncDispose]() {
            await cleanup.call(this);
        },
    };
}

/**
 * An object with a `Symbol.dispose` method.
 *
 * @category lib
 */
export type WithDisposable<T extends Rec> = T & Disposable;

/**
 * Adds synchronous cleanup to an object or function for use with `using`.
 * With one argument, the function itself becomes the resource and runs on disposal.
 * With two arguments, the cleanup function receives the target as `this` on disposal.
 * Without `Symbol.dispose`, the target stays unchanged. Call the cleanup function directly.
 *
 * @category lib
 */
export function withDisposable<T extends Fn>(disposer: Fn): WithDisposable<T>;
export function withDisposable<T extends Rec>(target: T, disposer: Fn): WithDisposable<T>;
export function withDisposable(...args: any[]): WithDisposable<any> {
    const [a, b] = args;
    if (!Symbol.dispose) return a;

    return Object.assign(a, toDisposable(b ?? a));
}

/**
 * A promise with a `Symbol.dispose` method for use with `using`.
 *
 * @category lib
 */
export type WithDisposablePending<T> = WithDisposable<Promise<Awaited<T>> & Disposable>;

/**
 * Makes a promise with a cleanup function.
 * You can use the same promise to get the value and to release the resource.
 *
 * @category lib
 */
export function withDisposablePending<T>(value: T, disposer: Fn): WithDisposablePending<T> {
    return withDisposable(Promise.resolve(value), disposer);
}

/**
 * Releases a resource.
 * If both disposal methods exist, the function uses `AsyncDisposable`.
 * If neither method exists, it does nothing.
 *
 * @category runtime
 */
export async function dispose(res: unknown): Promise<void> {
    if (isAsyncDisposable(res)) {
        await using _async = res;
    } else if (isDisposable(res)) {
        using _sync = res;
    }
}
