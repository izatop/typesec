import {assert, AssertionException} from "../assert.mts";

/**
 * A reference container with an assigned value of type `T`.
 *
 * @category lib
 */
export type ReadonlySettledValue<T> = {
    value: T;
};

/**
 * An empty reference container whose value is `undefined`.
 *
 * @category lib
 */
export type ReadonlyEmptyValue = {
    value: undefined;
};

/**
 * An empty reference or a container for a value of type `T`.
 *
 * @category lib
 */
export type ReadonlyContainer<T> = ReadonlySettledValue<T> | ReadonlyEmptyValue;

/**
 * A disposable, write-once reference.
 * You can supply the value after initialization.
 * Disposal clears the reference and leaves the resource unchanged.
 *
 * @category lib
 * @example using ref = new ReadonlyRef<string>()
 */
export class ReadonlyRef<T, TActual extends T | undefined = T | undefined> implements Disposable {
    readonly #container = {value: undefined};

    /**
     * Stores the value and returns the same reference with type `ReadonlyRef<T, T>`.
     * A second assignment or a value of `undefined` causes `AssertionException`.
     *
     * @category lib
     * @example const ready = ref.assign("ready")
     */
    public assign(value: T): ReadonlyRef<T, T> {
        assert(value !== undefined, new AssertionException("Value shouldn't be undefined"));
        assert(this.#container.value === undefined, new AssertionException("Unexpected value assignment"));
        assert(Object.isFrozen(this.#container.value), new AssertionException("Unexpected value assignment"));
        Object.assign(this.#container, {value});

        return this as ReadonlyRef<T, T>;
    }

    /**
     * Assigns the value once and returns the value itself.
     *
     * @category lib
     * @example const name = ref.use("Alice")
     */
    public use(value: T): T {
        return this.assign(value).value;
    }

    /**
     * Returns the value after assignment.
     * Before assignment and after disposal, the result is `undefined`.
     *
     * @category lib
     */
    public get value(): TActual {
        return this.#container.value as TActual;
    }

    /**
     * Checks if disposal has cleared the reference.
     * After disposal, you cannot assign a value.
     *
     * @category lib
     */
    public get disposed(): boolean {
        return Object.isFrozen(this.#container);
    }

    /**
     * Checks for an assigned value and narrows the reference so `value` has type `T`.
     *
     * @category lib
     */
    public has(): this is ReadonlyRef<T, T> {
        return this.#container.value !== undefined;
    }

    public [Symbol.dispose](): void {
        delete this.#container.value;
        Object.freeze(this.#container);
    }
}
