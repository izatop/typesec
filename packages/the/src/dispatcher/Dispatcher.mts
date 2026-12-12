import {assert, AssertionException} from "../assert.mts";
import {type WithDisposable, withDisposable} from "../disposable.mts";
import type {Fn, KeyOf, Promisify, Rec} from "../type.mts";

/**
 * A synchronous or asynchronous listener.
 * The argument types come from the tuple for event `K`.
 *
 * @category event
 */
export type DispatcherListener<E extends Rec<string, unknown[]>, K extends KeyOf<E, string>> = Fn<
    E[K],
    Promisify<void>
>;

/**
 * A typed event emitter that removes all listeners on disposal.
 * Map each event name to its argument tuple.
 *
 * @category event
 * @example using events = new Dispatcher<{progress: [number]}>()
 */
export class Dispatcher<E extends Rec<string, unknown[]>> extends DisposableStack {
    readonly #registry = new Map<KeyOf<E, string>, Set<Fn<any[], void>>>();

    /**
     * Adds an event listener and returns a disposable unsubscribe function.
     * To remove the listener, call the function or use `using`.
     *
     * @category event
     * @example using subscription = events.listen("progress", console.log)
     */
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

    /**
     * Removes one listener.
     * With only an event name, the method removes all listeners for that event.
     * Without arguments, it removes all subscriptions.
     *
     * @category event
     * @example events.off("progress", listener)
     */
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

    /**
     * Adds a listener and returns the dispatcher.
     * For an unsubscribe function, use `listen`.
     *
     * @category event
     */
    public on<K extends KeyOf<E, string>>(event: K, listener: DispatcherListener<E, K>): this {
        this.listen(event, listener);

        return this;
    }

    /**
     * Adds a listener for one event occurrence.
     * The dispatcher removes the listener after the callback returns.
     *
     * @category event
     * @example events.once("progress", console.log)
     */
    public once<K extends KeyOf<E, string>>(event: K, listener: DispatcherListener<E, K>): this {
        const dispose = this.listen(event, (...args) => {
            listener(...args);
            dispose();
        });

        return this;
    }

    /**
     * Sends the event arguments to each listener synchronously.
     * The dispatcher does not wait for promises.
     *
     * @category event
     * @example events.fire("progress", 50)
     */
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
