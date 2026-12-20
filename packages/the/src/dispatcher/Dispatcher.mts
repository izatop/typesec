import {assert, AssertionException} from "../assert.mjs";
import {type WithDisposable, withDisposable} from "../disposable.mjs";
import type {Fn, KeyOf, Promisify, Rec} from "../type.mjs";

const disposeSymbol: typeof Symbol.dispose = Symbol.dispose ?? Symbol("dispose");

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
 * Call `dispose()` directly or use `using` where `Symbol.dispose` is available.
 * The dispatcher does not require a `DisposableStack`.
 *
 * @category event
 * @example
 * const events = new Dispatcher<{progress: [number]}>()
 * events.once("progress", console.log).fire("progress", 50)
 * events.dispose()
 */
export class Dispatcher<E extends Rec<string, unknown[]>> implements Disposable {
    readonly #registry = new Map<KeyOf<E, string>, Map<Fn<any[], void>, {dispose(): void} | undefined>>();
    #disposed = false;

    /**
     * Reports whether the dispatcher has closed registration and removed all listeners.
     *
     * @category event
     */
    public get disposed(): boolean {
        return this.#disposed;
    }

    /**
     * Adds an event listener and returns an unsubscribe function.
     * Call the function directly or use `using` where `Symbol.dispose` is available.
     * If you pass a remover, the dispatcher calls its `dispose()` before each listener call.
     * Registering the same listener for the same event replaces its previous remover.
     *
     * @category event
     * @example using subscription = events.listen("progress", console.log)
     */
    public listen<K extends KeyOf<E, string>>(
        event: K,
        listener: DispatcherListener<E, K>,
        remover?: {dispose(): void},
    ): WithDisposable<Fn<[], void>> {
        assert(!this.disposed, new AssertionException("Unexpected use: dispatcher has been disposed"));

        let listeners = this.#registry.get(event);
        if (!listeners) {
            listeners = new Map();
            this.#registry.set(event, listeners);
        }

        listeners.set(listener, remover);

        return withDisposable(() => listeners.delete(listener));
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
            this.#registry.get(event)?.delete(listener);

            return this;
        }

        if (event) {
            this.#registry.get(event)?.clear();

            return this;
        }

        for (const listeners of this.#registry.values()) {
            listeners.clear();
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
        this.listen(event, listener, {dispose: () => this.off(event, listener)});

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
        const listeners = this.#registry.get(event);
        if (!listeners) return;

        for (const [listener, disposer] of listeners.entries()) {
            disposer?.dispose();
            listener(...args);
        }
    }

    /**
     * Removes all listeners and prevents new subscriptions.
     * After disposal, `listen`, `on` and `once` throw. Repeated disposal has no effect.
     *
     * @category event
     */
    public dispose(): void {
        if (this.#disposed) return;

        this.#disposed = true;
        this.off();
    }

    public [disposeSymbol](): void {
        this.dispose();
    }
}
