import {is, isInstance} from "@typesec/the";
import type {Fn, Promisify, Rec} from "@typesec/the/type";

/**
 * Checks if an object or function has the `Symbol.asyncDispose` property.
 *
 * @category guard
 */
export function isAsyncDisposable(res: unknown): res is AsyncDisposable {
    return (isInstance(res) || is(res, "function")) && Reflect.has(res, Symbol.asyncDispose);
}

/**
 * Checks if an object or function has the `Symbol.dispose` property.
 *
 * @category guard
 */
export function isDisposable(res: unknown): res is Disposable {
    return (isInstance(res) || is(res, "function")) && Reflect.has(res, Symbol.dispose);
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
 * Adds a cleanup function to an object for use with `using`.
 *
 * @category lib
 */
export function withDisposable<T extends Rec>(target: T, disposer: Fn): WithDisposable<T> {
    return Object.assign(target, toDisposable(disposer));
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
