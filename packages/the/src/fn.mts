import type {Constructor, Fn, Fnify, Nullable, Nullish, Rec} from "./type.mjs";

/**
 * The `typeof` results `is` accepts.
 *
 * @category guard
 */
export type TypeCheckList = "function" | "string" | "boolean" | "number" | "bigint" | "object" | "symbol";

/**
 * The `typeof` results `is` accepts.
 *
 * @category guard
 * @deprecated misspelled, use `TypeCheckList`
 */
export type TypeCheckcList = TypeCheckList;

/**
 * Compares `typeof` with the specified type.
 * For example, `is(v, "string")` narrows the type of `v` to `string`.
 *
 * @category guard
 * @example if (is(value, "function")) value();
 */
export function is(value: unknown, type: "symbol"): value is symbol;
export function is(value: unknown, type: "undefined"): value is undefined;
export function is<T extends Rec>(value: unknown, type: "object"): value is T | null;
export function is(value: unknown, type: "bigint"): value is bigint;
export function is(value: unknown, type: "number"): value is number;
export function is(value: unknown, type: "boolean"): value is boolean;
export function is(value: unknown, type: "string"): value is string;
export function is<T extends Fn<any[], any>>(value: unknown, type: "function"): value is T;
export function is<T extends TypeCheckList>(value: unknown, type: T): boolean {
    return typeof value === type;
}

/**
 * Checks if the value converts to `true`.
 * This check excludes `null` and `undefined` from the result type.
 *
 * @category guard
 */
export function truify<T>(value: T): value is NonNullable<T> {
    return Boolean(value);
}

/**
 * Checks if the value is a non-null object.
 * Arrays pass this check.
 *
 * @category guard
 */
export function isInstance<T extends Rec>(value: unknown): value is T {
    return typeof value === "object" && value !== null;
}

/**
 * Checks for a synchronous iterator method without starting iteration.
 *
 * @category guard
 */
export function isIterable(value: unknown): value is Iterable<unknown> {
    return is((value as Partial<Iterable<unknown>> | null)?.[Symbol.iterator], "function");
}

/**
 * Checks for an asynchronous iterator method without opening the stream.
 *
 * @category guard
 */
export function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
    return is((value as Partial<AsyncIterable<unknown>> | null)?.[Symbol.asyncIterator], "function");
}

/**
 * Checks for both an asynchronous iterator method and a callable `next` method.
 *
 * @category guard
 */
export function isAsyncIterableIterator(value: unknown): value is AsyncIterableIterator<unknown> {
    return isAsyncIterable(value) && "next" in value && is(value.next, "function");
}

/**
 * Checks whether the value supports `new` without calling it.
 * Regular functions can also be constructors.
 *
 * @category guard
 */
export function isConstructor(value: unknown): value is Constructor<unknown> {
    return is(value, "function") && isNotThrow(() => Reflect.construct(Object, [], value));
}

/**
 * Checks whether a value can be a `WeakMap` key or a `WeakSet` member.
 * Objects, functions and symbols outside the global symbol registry qualify.
 *
 * @category guard
 * @example if (isWeakKey(value)) seen.add(value);
 */
export function isWeakKey(value: unknown): value is WeakKey {
    return isInstance(value) || is(value, "function") || (is(value, "symbol") && Symbol.keyFor(value) === undefined);
}

/**
 * Selects `then` if the value converts to `true`.
 * Otherwise, the function selects the alternative.
 * Each option can be a value or a function.
 *
 * @category control
 * @example when(user, (u) => u.name, "anonymous")
 */
export function when<T, R1>(value: T, then: Fn<[NonNullable<T>], R1> | R1): R1 | undefined;
export function when<T, R1, R2>(value: T, then: Fn<[NonNullable<T>], R1> | R1, fallback: Fnify<R2>): R1 | R2;
export function when<T, R1, R2>(
    value: T,
    then: Fn<[NonNullable<T>], R1> | R1,
    fallback?: Fnify<R2>,
): R1 | R2 | undefined {
    return value ? (is(then, "function") ? then(value) : then) : is(fallback, "function") ? fallback() : fallback;
}

/**
 * Converts a value to a function that returns the value.
 * An input function stays unchanged.
 *
 * @category control
 */
export function fnify<T>(value: Fnify<T>): Fn<[], T> {
    return is(value, "function") ? value : () => value;
}

/**
 * Calls a function without arguments.
 * Other values stay unchanged.
 *
 * @category control
 */
export function defnify<R>(value: Fnify<R>): R {
    return is(value, "function") ? value() : value;
}

/**
 * Checks if the value is `null`.
 *
 * @category guard
 */
export function isNullable<T>(value: Nullable<T>): value is null {
    return value === null;
}

/**
 * Checks if the value is `null` or `undefined`.
 *
 * @category guard
 */
export function isNullish<T>(value: Nullish<T>): value is null | undefined {
    return value === null || value === undefined;
}

/**
 * Calls the function with the specified arguments.
 * If the input is not a function, the result is the input.
 *
 * @category control
 */
export function invoke<T, A extends any[]>(target: Fn<A, T>, ...args: A): T;
export function invoke<T>(target: T, ...args: any[]): T;
export function invoke(target: any, ...args: any[]): any {
    return is(target, "function") ? target(...args) : target;
}

const onceRef = new WeakMap<Fn<[], any>, any>();

/**
 * Stores the first result for each source function.
 * If this result is `null` or `undefined`, subsequent calls run the function again.
 *
 * @category control
 */
function once<R>(fn: Fn<[], R>): Fn<[], R> {
    return (): R => {
        const res = onceRef.get(fn) ?? fn();
        if (!onceRef.has(fn)) {
            onceRef.set(fn, res);
        }

        return res;
    };
}

/**
 * Formats a value for logs and messages.
 * The function handles `null`, `undefined`, `bigint`, `symbol` and `Date`.
 * If JSON conversion fails, it uses `Object.prototype.toString`.
 *
 * @category string
 */
function toStringValue(value: unknown): string {
    if (value === null) return "null";
    if (value === undefined) return "undefined";

    if (typeof value === "bigint") {
        value = String(value).concat("n");
    }

    if (typeof value === "symbol") {
        value = value.toString();
    }

    if (value instanceof Date) {
        try {
            return value.toISOString();
        } catch {
            return value.toString();
        }
    }

    try {
        return JSON.stringify(value);
    } catch {
        return Object.prototype.toString.call(value);
    }
}

/**
 * Creates a function with the specified name for traces.
 * The new function passes its arguments to the original function.
 *
 * @category control
 * @example main(fn.arrow("cli", () => runApplication(path)))
 */
function arrow<F extends Fn<any[], any>>(name: string, fn: F): F {
    return {[name]: (...args: any[]) => fn(...args)}[name] as F;
}

/**
 * A function or class that `named` can rename.
 *
 * @category type
 */
export type NamedObject = Fn<any[], any> | {new (): unknown};

/**
 * Creates a named function or a named subclass from the specified target.
 *
 * @category control
 */
function named<T extends NamedObject>(name: string, target: T): T {
    const isClass = is(target, "function") && Function.prototype.toString.call(target).startsWith("class ");

    return is(target, "function") && !isClass
        ? arrow(name, target)
        : ({[name]: class extends (target as any) {}}[name] as T);
}

/**
 * Creates an instance from a class or from the constructor of an existing instance.
 * Pass the class to check constructor arguments at compile time.
 *
 * @category control
 */
function construct<T, A extends any[]>(target: Constructor<T, A>, ...args: A): T;
function construct<T extends object>(target: T extends Function ? never : T, ...args: unknown[]): T;
function construct<T extends {constructor: Function} | Function, A extends any[]>(target: T, ...args: A): T {
    const ctor = (is(target, "function") ? target : target.constructor) as Constructor<T>;

    return new ctor(...args);
}

/**
 * Creates a function that passes the result of the first function to the second function.
 *
 * @category control
 */
function combine<V1, V2, R>(fn1: Fn<[V1], V2>, fn2: Fn<[V2], R>): Fn<[V1], R> {
    return (v1: V1) => fn2(fn1(v1));
}

/**
 * Checks if the callback throws an exception during the call.
 *
 * @category guard
 */
function isThrow(fn: Fn<[], unknown>): boolean {
    try {
        fn();

        return false;
    } catch {
        return true;
    }
}

/**
 * Checks if the callback returns without a synchronous exception.
 *
 * @category guard
 */
function isNotThrow(fn: Fn<[], unknown>): boolean {
    return !isThrow(fn);
}

/**
 * Creates a function that ignores its arguments and returns the same value on every call.
 * If you omit the value or pass `null` or `undefined`, the function returns `undefined`.
 *
 * @category control
 * @example const deny = fn.stub(false);
 */
function stub<A extends unknown[]>(): Fn<A, never>;
function stub<A extends unknown[], R>(returns: R): Fn<A, R>;
function stub<A extends unknown[], R>(returns?: R): Fn<A, R> {
    return () => (returns ?? void 0) as R;
}

/**
 * Provides type checks and functions to create, name and combine callbacks.
 *
 * @category control
 */
export const fn = {
    is,
    stub,
    once,
    when,
    fnify,
    arrow,
    named,
    defnify,
    invoke,
    isInstance,
    isIterable,
    isAsyncIterable,
    isAsyncIterableIterator,
    isConstructor,
    isWeakKey,
    isNullable,
    isNullish,
    isThrow,
    isNotThrow,
    toStringValue,
    construct,
    truify,
    combine,
};
