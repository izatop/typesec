import {assert, type Fn} from "@typesec/the";
import {async} from "@typesec/the/async";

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
 * The state of the reference.
 * The initial state is `none`.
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
 * Stores a value from a factory on first use.
 * Concurrent calls to `ensure` share the pending promise.
 * The reference stores the result or the error until `update` or `replace` changes it.
 *
 * @category lib
 * @example new Ref(() => 42).ensure()
 * @example await new Ref(async () => 42).ensure()
 */
export class Ref<T> {
    /**
     * The current state of the reference.
     * The reference is initially empty.
     *
     * @category lib
     */
    ref: RefState<RefValue<T>> = {state: "none"};

    readonly #factory: Fn<[], T>;

    /**
     * Creates an empty reference. The first request calls the factory, which can return a value, a promise or
     * a thenable.
     */
    constructor(factory: Fn<[], T>) {
        this.#factory = factory;
    }

    /**
     * Indicates if the reference contains a value or a pending promise.
     * The states `none` and `error` give `false`.
     *
     * @category lib
     */
    public get persisted(): boolean {
        return this.ref.state === "persisted" || this.ref.state === "pending";
    }

    /**
     * Calls the factory on first use.
     * Subsequent calls return the pending promise or the stored value.
     * If the factory fails, the method throws the stored error.
     *
     * @category lib
     */
    public ensure(): RefReturn<T> {
        if (this.ref.state === "none") {
            this.ref = this.#update();
        }

        if (this.ref.state === "error") {
            throw this.ref.error;
        }

        assert(this.ref.state === "persisted" || this.ref.state === "pending", "Ref is in an unexpected state");

        return this.ref.value as RefReturn<T>;
    }

    /**
     * Replaces the value or promise.
     * The result of an earlier promise cannot change the new state.
     *
     * @category lib
     */
    public replace(value: T | RefValue<T>) {
        this.ref = this.#result(value);
    }

    /**
     * Stores the specified state.
     * If you omit the state, the method calls the factory again.
     *
     * @category lib
     */
    public update(ref?: RefResult<RefValue<T>>) {
        this.ref = ref ?? this.#update();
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
                    if (this.ref === pending) this.ref = {state: "persisted", value};
                },
                (error) => {
                    if (this.ref === pending) this.ref = {state: "error", error};
                },
            );

            return pending;
        }

        return {state: "persisted", value: value as RefValue<T>};
    }
}
