import type {Fn} from "@typesec/the";

/**
 * Registers event listeners and removes them when you dispose of the stack.
 *
 * @category lib
 */
export class DisposableListener extends DisposableStack {
    /**
     * Registers a listener and returns it.
     * The stack calls `dispose` with the same listener during cleanup.
     *
     * @category lib
     */
    public createDisposableListener<A extends any[], R>(
        listener: Fn<A, R>,
        listen: (listener: Fn<A, R>) => unknown,
        dispose: (listener: Fn<A, R>) => unknown,
    ): Fn<A, R> {
        listen(listener);
        this.defer(() => dispose(listener));

        return listener;
    }
}
