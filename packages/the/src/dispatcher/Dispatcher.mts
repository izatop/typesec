import {assert, AssertionException} from "../assert.mts";
import {type WithDisposable, withDisposable} from "../disposable.mts";
import type {Fn, KeyOf, Promisify, Rec} from "../type.mts";

export type DispatcherListener<E extends Rec<string, unknown[]>, K extends KeyOf<E, string>> = Fn<
    E[K],
    Promisify<void>
>;

export class Dispatcher<E extends Rec<string, unknown[]>> extends DisposableStack {
    readonly #registry = new Map<KeyOf<E, string>, Set<Fn<any[], void>>>();

    public listen<K extends KeyOf<E, string>>(
        event: K,
        listener: DispatcherListener<E, K>,
    ): WithDisposable<Fn<[], void>> {
        assert(!this.disposed, new AssertionException("Unexpected use: dispatcher has been disposed"));

        const listeners = this.#ensure(event);
        listeners.add(listener);

        const disposer = () => listeners.delete(listener);
        const disposable = withDisposable(disposer, disposer);
        this.defer(disposable);

        return disposable;
    }

    public off(): this;
    public off<K extends KeyOf<E, string>>(event: K): this;
    public off<K extends KeyOf<E, string>>(event: K, listener: DispatcherListener<E, K>): this;
    public off(...args: any[]): this {
        const [event, listener] = args;
        if (listener) {
            const listeners = this.#ensure(event);
            listeners.delete(listener);

            return this;
        }

        if (event) {
            const listeners = this.#ensure(event);
            listeners.clear();

            return this;
        }

        this.#registry.clear();

        return this;
    }

    public on<K extends KeyOf<E, string>>(event: K, listener: DispatcherListener<E, K>): this {
        this.listen(event, listener);

        return this;
    }

    public once<K extends KeyOf<E, string>>(event: K, listener: DispatcherListener<E, K>): this {
        const dispose = this.listen(event, (...args) => {
            listener(...args);
            dispose();
        });

        return this;
    }

    public fire<K extends KeyOf<E, string>>(event: K, ...args: E[K]) {
        const listeners = this.#ensure(event);
        listeners.forEach((listener) => listener(...args));
    }

    #ensure<K extends KeyOf<E, string>>(event: K): Set<Fn<E[K], void>> {
        return this.#registry.getOrInsertComputed(event, () => new Set());
    }

    public override [Symbol.dispose]() {
        super[Symbol.dispose]();
        this.#registry.clear();
    }
}
