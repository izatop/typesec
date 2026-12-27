import type {TaskController} from "./TaskController.mts";

/**
 * A promise that resolves when its heartbeat is disposed or its task is aborted.
 * Call `detach()` to resolve this watch early with its original value.
 * Call `reject(reason)` to reject only this watch.
 *
 * @category runtime
 * @see Heartbeat.watch
 */
export type HeartbeatWatch<T> = Promise<T> & {
    detach(): void;
    reject(reason?: unknown): void;
};

const weakMap = new WeakMap<TaskController, Set<Heartbeat>>();

/**
 * Manages a group of promises that settle when the task controller is aborted or disposed.
 * Dispose the heartbeat to resolve all its pending watches early.
 *
 * @category runtime
 * @see heartbeat
 */
export class Heartbeat extends DisposableStack {
    readonly #defer = Promise.withResolvers();
    readonly #disposers = new Set<Heartbeat>();
    readonly #signal: AbortSignal;

    constructor(controller: TaskController) {
        super();
        this.#signal = controller.signal;
        this.#disposers = weakMap.getOrInsertComputed(controller, () => {
            controller.defer(() => {
                for (const item of weakMap.get(controller) ?? []) {
                    item.dispose();
                }
            });

            return new Set();
        });

        this.#disposers.add(this);
        this.defer(() => {
            this.#defer.resolve();
            this.#disposers.delete(this);
        });

        const onAbort = () => this.dispose();
        this.#signal.addEventListener("abort", onAbort, {once: true});
        this.defer(() => this.#signal.removeEventListener("abort", onAbort));

        // The event does not repeat for a task that was aborted before.
        if (this.#signal.aborted) {
            this.dispose();
        }
    }

    /**
     * Returns a promise that resolves with the supplied value when the heartbeat is disposed.
     * An abort of the task disposes of the heartbeat. After the abort, a new watch resolves at once.
     * Without a value, the promise resolves with `undefined`.
     * Each watch can resolve or reject independently. Without an abort, a disposed heartbeat throws `ReferenceError`.
     *
     * @category runtime
     * @example
     * using group = heartbeat()
     * const result = group.watch(42)
     * result.detach()
     * await result // 42
     * @see HeartbeatWatch
     */
    public watch(): HeartbeatWatch<void>;
    public watch<T>(value: T): HeartbeatWatch<T>;
    public watch(value?: unknown): HeartbeatWatch<unknown> {
        const {promise, resolve, reject} = Promise.withResolvers();
        Object.defineProperties(promise, {
            detach: {
                value: () => resolve(value),
                configurable: false,
                enumerable: false,
            },
            reject: {
                value: (reason?: unknown) => reject(reason),
                configurable: false,
                enumerable: false,
            },
        });

        if (this.#signal.aborted) {
            resolve(value);
        } else {
            this.defer(() => void resolve(value));
        }

        return promise as HeartbeatWatch<unknown>;
    }
}
