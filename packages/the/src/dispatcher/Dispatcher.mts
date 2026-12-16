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
    readonly #registry = new Map<KeyOf<E, string>, Map<Fn<any[], void>, DisposableStack | undefined>>();

    /**
     * Adds an event listener and returns a disposable unsubscribe function.
     * To remove the listener, call the function or use `using`.
     * If you pass a stack, the dispatcher disposes it before calling the listener.
     * Registering the same listener for the same event replaces its previous stack.
     *
     * @category event
     * @example using subscription = events.listen("progress", console.log)
     */
    public listen<K extends KeyOf<E, string>>(
        event: K,
        listener: DispatcherListener<E, K>,
        remover?: DisposableStack,
    ): WithDisposable<Fn<[], void>> {
        assert(!this.disposed, new AssertionException("Unexpected use: dispatcher has been disposed"));

        const listeners = this.#ensure(event);
        listeners.set(listener, remover);

        const disposer = () => listeners.delete(listener);

        return withDisposable(disposer);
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
     * The dispatcher removes the listener before calling it, even if the callback throws.
     * To cancel the subscription before the event, pass the original listener to `off`.
     *
     * @category event
     * @example events.once("progress", console.log)
     */
    public once<K extends KeyOf<E, string>>(event: K, listener: DispatcherListener<E, K>): this {
        const stack = new DisposableStack();
        stack.use(this.listen(event, listener, stack));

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
        for (const [listener, disposer] of listeners.entries()) {
            disposer?.dispose();
            listener(...args);
        }
    }

    #ensure<K extends KeyOf<E, string>>(event: K): Map<Fn<E[K], void>, DisposableStack | undefined> {
        return this.#registry.getOrInsertComputed(event, () => new Map());
    }

    public override [Symbol.dispose]() {
        super[Symbol.dispose]();
        this.#registry.clear();
    }
}
