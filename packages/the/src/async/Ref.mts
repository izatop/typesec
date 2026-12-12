import {assert} from "../assert.mts";
import {async} from "../async.mts";
import {Dispatcher} from "../dispatcher.mts";
import type {Fn} from "../type.mts";

/**
 * The state of a factory result.
 * It contains a pending promise, a value of type `T` or an error.
 *
 * @category lib
 */
export type RefResult<T> =
    | {state: "pending"; value: Promise<T>}
    | {state: "persisted"; value: T}
    | {state: "error"; error: unknown};

/**
 * The cache state, including `none` before the first factory call.
 *
 * @category lib
 */
export type RefState<T> = RefResult<T> | {state: "none"};

/**
 * Extracts the value type from `Promise` or `PromiseLike`.
 * Other types stay unchanged.
 *
 * @category lib
 */
export type RefValue<T> = T extends PromiseLike<infer R> ? R : T;

/**
 * The return type of `ensure`.
 * A synchronous factory gives `T`.
 * For an asynchronous factory, the result is `R | Promise<R>`.
 *
 * @category lib
 */
export type RefReturn<T> = T extends PromiseLike<infer R> ? R | Promise<R> : T;

/**
 * A lazy cache for a synchronous or asynchronous factory.
 * Concurrent callers share one pending promise.
 * The cache keeps the value or error until `update` or `replace` changes it.
 *
 * @category lib
 * @example new Ref(() => 42).ensure()
 * @example await new Ref(() => loadUser(id)).ensure()
 */
export class Ref<T> extends Dispatcher<{update: [RefState<RefValue<T>>]}> {
    /** The current value, pending operation or error. The reference is initially empty. */
    #state: RefState<RefValue<T>> = {state: "none"};

    readonly #factory: Fn<[], T>;

    /**
     * Creates an empty reference. The first request calls the factory, which can return a value, a promise or
     * a thenable.
     */
    constructor(factory: Fn<[], T>) {
        super();
        this.#factory = factory;
    }

    /**
     * Reads the cache state without a call to the factory.
     * The possible states are `none`, `pending`, `persisted` and `error`.
     *
     * @category lib
     */
    public get ref(): RefState<RefValue<T>> {
        return this.#state;
    }

    /**
     * Checks if the cache contains a pending promise or a value.
     * An empty cache or a failure gives `false`.
     *
     * @category lib
     */
    public get persisted(): boolean {
        return this.#state.state === "persisted" || this.#state.state === "pending";
    }

    /**
     * Calls `ensure` to initialize the lazy cache or get the pending promise or stored value.
     *
     * @category lib
     */
    public persist(): RefReturn<T> {
        return this.ensure();
    }

    /**
     * Starts the factory on first use.
     * Callers share the pending promise and then get the cached value.
     * After a failure, subsequent calls throw the stored error synchronously.
     *
     * @category lib
     * @example const value = await ref.ensure()
     */
    public ensure(): RefReturn<T> {
        if (this.#state.state === "none") {
            this.#state = this.#update();
        }

        if (this.#state.state === "error") {
            throw this.#state.error;
        }

        assert(this.#state.state === "persisted" || this.#state.state === "pending", "Ref is in an unexpected state");

        return this.#state.value as RefReturn<T>;
    }

    /**
     * Replaces the cached value or promise without a call to the factory.
     * An earlier promise cannot change the new state.
     *
     * @category lib
     */
    public replace(value: T | RefValue<T>) {
        this.#state = this.#result(value);
    }

    /**
     * Calls the factory again to refresh the cache.
     * If you supply a state, the method stores it directly.
     *
     * @category lib
     */
    public update(ref?: RefResult<RefValue<T>>) {
        this.#state = ref ?? this.#update();
    }

    #update(): RefResult<RefValue<T>> {
        try {
            return this.#result(this.#factory());
        } catch (error) {
            return {state: "error", error};
        }
    }

    #result(value: T | RefValue<T>): RefResult<RefValue<T>> {
        if (async.isThenable(value)) {
            const promise = Promise.resolve(value) as Promise<RefValue<T>>;
            const pending = {state: "pending", value: promise} as const;
            promise.then(
                (value) => {
                    if (this.#state === pending) this.#state = {state: "persisted", value};
                },
                (error) => {
                    if (this.#state === pending) this.#state = {state: "error", error};
                },
            );

            return pending;
        }

        return {state: "persisted", value: value as RefValue<T>};
    }
}
