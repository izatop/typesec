import {fn} from "./fn.mjs";
import object from "./object.mjs";
import type {Fn, MaybeThenable} from "./type.mjs";

/**
 * Checks if the value is an instance of `Promise`.
 *
 * @category async
 */
function isPromise<R = unknown>(value: Promise<R> | R): value is Promise<R> {
    return value instanceof Promise;
}

/**
 * Checks if the value is an object with a `then` method.
 *
 * @category async
 */
function isPromiseLike<R = unknown>(value: MaybeThenable<R>): value is PromiseLike<R> {
    return object.is(value) && object.has(value, "then") && fn.is(value.then, "function");
}

/**
 * Checks for a native promise or a thenable object.
 * A pipeline can use this check to stay synchronous until a step returns a thenable.
 *
 * @category async
 */
function isThenable<R = unknown>(value: MaybeThenable<R>): value is PromiseLike<R> {
    return isPromise(value) || isPromiseLike(value);
}

/**
 * Checks if the value is an asynchronous generator object.
 *
 * @category async
 */
function isAsyncGenerator<T>(obj: unknown): obj is AsyncGenerator<T> {
    return Object.prototype.toString.call(obj) === "[object AsyncGenerator]";
}

/**
 * Checks if the value is an `async function`.
 *
 * @category async
 */
function isAsyncFunction<T>(obj: unknown): obj is AsyncGenerator<T> {
    return Object.prototype.toString.call(obj) === "[object AsyncFunction]";
}

// An async generator object's constructor is the shared AsyncGeneratorFunction.prototype.
const asyncGeneratorFunctionPrototype = (async function* () {})().constructor;

/**
 * Identifies an asynchronous generator function before a call creates the generator object.
 *
 * @category async
 */
function isAsyncGeneratorFunction<A extends any[], R>(
    fn: Fn<A, R | AsyncGenerator<R>>,
): fn is Fn<A, AsyncGenerator<R>> {
    return asyncGeneratorFunctionPrototype.isPrototypeOf(fn);
}

/**
 * Guards for promises, thenables and async generators.
 *
 * @category async
 */
export const async = {
    isPromise,
    isThenable,
    isPromiseLike,
    isAsyncFunction,
    isAsyncGenerator,
    isAsyncGeneratorFunction,
};

export * from "./async/Ref.mjs";
export * from "./async/DeadlineTimeout.mjs";
export * from "./async/DeferredBatch.mjs";
