import {assert, AssertionException} from "../assert.mts";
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
 * A lazy cache for a synchronous or asynchronous factory.
 * Concurrent callers share one pending promise.
 * Use `reset` to clear the cache or `replace` to supply a value without a factory.
 *
 * @category lib
 * @example
 * const ref = new Ref<number>()
 * ref.replace(42)
 * ref.ensure() // 42
 */
export class Ref<T> extends Dispatcher<{update: [RefState<Awaited<T>>]}> {
    /** The current value, pending operation or error. The reference is initially empty. */
    #state: RefState<Awaited<T>> = {state: "none"};

    readonly #factory?: Fn<[], T>;

    /**
     * Creates an empty reference with an optional factory.
     */
    constructor(factory?: Fn<[], T>) {
        super();
        this.#factory = factory;
    }

    /**
     * Reads the cache state without a call to the factory.
     * The possible states are `none`, `pending`, `persisted` and `error`.
     *
     * @category lib
     */
    public get ref(): RefState<Awaited<T>> {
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
    public persist(): T | Awaited<T> {
        return this.ensure();
    }

    /**
     * Clears the cached value, pending promise or error without calling the factory.
     * Pending work continues, but its result cannot change the cache after a reset.
     *
     * @category lib
     * @example
     * let calls = 0
     * const ref = new Ref(() => ++calls)
     * ref.ensure() // 1
     * ref.reset()
     * ref.ensure() // 2
     * @see Ref.update
     */
    public reset(): void {
        this.#state = {state: "none"};
    }

    /**
     * Starts the factory on first use or after a reset.
     * If the cache is empty and no factory exists, this method throws synchronously.
     * Callers share the pending promise and then get the cached value.
     * After a failure, subsequent calls throw the stored error synchronously.
     *
     * @category lib
     * @see Ref.reset
     * @see Ref.replace
     */
    public ensure(): T | Awaited<T> {
        if (this.#state.state === "none") {
            this.#state = this.#update();
        }

        if (this.#state.state === "error") {
            throw this.#state.error;
        }

        assert(this.#state.state === "persisted" || this.#state.state === "pending", "Ref is in an unexpected state");

        return this.#state.value as T;
    }

    /**
     * Replaces the cached value or promise without a call to the factory.
     * An earlier promise cannot change the new state.
     *
     * @category lib
     */
    public replace(value: T): void {
        this.#state = this.#result(value);
    }

    /**
     * Calls the factory to refresh the cache.
     * Without a factory or an explicit state, the cache stores an assertion error.
     * If you supply a state, the method stores it directly.
     *
     * @category lib
     */
    public update(ref?: RefResult<Awaited<T>>): void {
        this.#state = ref ?? this.#update();
    }

    #update(): RefResult<Awaited<T>> {
        try {
            assert(this.#factory, new AssertionException("No factory provided"));
            return this.#result(this.#factory());
        } catch (error) {
            return {state: "error", error};
        }
    }

    #result(value: T): RefResult<Awaited<T>> {
        if (async.isThenable(value)) {
            const promise = Promise.resolve(value) as Promise<Awaited<T>>;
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

        return {state: "persisted", value: value as Awaited<T>};
    }
}
