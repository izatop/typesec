import type {TaskController} from "./TaskController.mts";

/**
 * A promise that resolves when its heartbeat is disposed.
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
 * Manages a group of promises that settle when the task controller is disposed.
 * Dispose the heartbeat to resolve all its pending watches early.
 *
 * @category runtime
 * @see heartbeat
 */
export class Heartbeat extends DisposableStack {
    readonly #defer = Promise.withResolvers();
    readonly #disposers = new Set<Heartbeat>();

    constructor(controller: TaskController) {
        super();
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
    }

    /**
     * Returns a promise that resolves with the supplied value when the heartbeat is disposed.
     * Without a value, the promise resolves with `undefined`.
     * Each watch can resolve or reject independently. A disposed heartbeat throws `ReferenceError`.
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

        this.defer(() => void resolve(value));

        return promise as HeartbeatWatch<unknown>;
    }
}
