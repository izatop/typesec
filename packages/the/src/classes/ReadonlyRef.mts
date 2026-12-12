import {assert, AssertionException} from "../assert.mts";

export type ReadonlySettledValue<T> = {
    value: T;
};

export type ReadonlyEmptyValue = {
    value: undefined;
};

export type ReadonlyContainer<T> = ReadonlySettledValue<T> | ReadonlyEmptyValue;

export class ReadonlyRef<T, TActual extends T | undefined = undefined> implements Disposable {
    readonly #container = {value: undefined};

    public assign(value: T): ReadonlyRef<T, T> {
        assert(value !== undefined, new AssertionException("Value shouldn't be undefined"));
        assert(this.#container.value === undefined, new AssertionException("Unexpected value assignment"));
        assert(Object.isFrozen(this.#container.value), new AssertionException("Unexpected value assignment"));
        Object.assign(this.#container, {value});

        return this as ReadonlyRef<T, T>;
    }

    public use(value: T): T {
        return this.assign(value).value;
    }

    public get value(): TActual {
        return this.#container.value as TActual;
    }

    public get disposed(): boolean {
        return Object.isFrozen(this.#container);
    }

    public has(): this is ReadonlyRef<T, T> {
        return this.#container.value !== undefined;
    }

    public [Symbol.dispose](): void {
        delete this.#container.value;
        Object.freeze(this.#container);
    }
}
