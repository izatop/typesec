import {Dispatcher as EventDispatcher} from "@typesec/the/dispatcher";
import type {Rec} from "@typesec/the/type";

/**
 * A typed event dispatcher that also manages server resources in a `DisposableStack`.
 * Use `@typesec/the/dispatcher` if you only need event subscriptions.
 * Import `@typesec/runtime/dispatcher` to use this class without starting the host manager.
 *
 * @category runtime
 * @example
 * using events = new Dispatcher<{ready: []}>()
 * events.defer(() => console.log("closed"))
 * events.once("ready", () => console.log("ready")).fire("ready")
 */
export class Dispatcher<E extends Rec<string, unknown[]>> extends EventDispatcher<E> implements DisposableStack {
    readonly #stack = new DisposableStack();

    public get [Symbol.toStringTag](): string {
        return "Dispatcher";
    }

    /**
     * Registers a resource for cleanup and returns it. Null and undefined pass through.
     *
     * @category runtime
     */
    public use<T extends Disposable | null | undefined>(value: T): T {
        return this.#stack.use(value);
    }

    /**
     * Registers a cleanup function for a value and returns the value.
     *
     * @category runtime
     */
    public adopt<T>(value: T, onDispose: (value: T) => void): T {
        return this.#stack.adopt(value, onDispose);
    }

    /**
     * Registers a function to run when the stack closes.
     *
     * @category runtime
     */
    public defer(onDispose: () => void): void {
        this.#stack.defer(onDispose);
    }

    /**
     * Transfers resource cleanup to a new stack and closes the dispatcher.
     * Event subscriptions end immediately. Dispose the returned stack to release the resources.
     *
     * @category runtime
     */
    public move(): DisposableStack {
        const stack = this.#stack.move();
        super.dispose();

        return stack;
    }

    /**
     * Removes all listeners, then releases resources in reverse registration order.
     *
     * @category runtime
     */
    public override dispose(): void {
        super.dispose();
        this.#stack.dispose();
    }
}
