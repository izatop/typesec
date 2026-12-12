import {dispose} from "../runtime/dispose.mjs";

/**
 * The state of a cleanup attempt.
 * The `settled` state includes success and failure.
 *
 * @category resource
 * @internal
 */
export type DisposalEntryState = "idle" | "disposing" | "settled";

/**
 * Tracks one cleanup attempt for a resource and stores the result.
 *
 * @category resource
 * @internal
 */
export class DisposalEntry {
    /**
     * The resource held until its owner releases this entry.
     *
     * @category resource
     */
    public readonly resource: Disposable | AsyncDisposable;

    #state: DisposalEntryState = "idle";
    #pending: Promise<void> | undefined;
    #settled: PromiseWithResolvers<void> | undefined;

    /** Holds the resource without starting cleanup. */
    constructor(resource: Disposable | AsyncDisposable) {
        this.resource = resource;
    }

    /**
     * The current state of the cleanup attempt.
     *
     * @category resource
     */
    public get state(): DisposalEntryState {
        return this.#state;
    }

    /**
     * A promise that resolves after cleanup succeeds or fails.
     * A wait for this promise does not start cleanup.
     *
     * @category resource
     */
    public get settled(): Promise<void> {
        if (this.#state === "settled") {
            return Promise.resolve();
        }

        this.#settled ??= Promise.withResolvers<void>();

        return this.#settled.promise;
    }

    /**
     * Starts cleanup in a microtask.
     * All calls return the same promise, even after a failure.
     *
     * @category resource
     */
    public dispose(): Promise<void> {
        if (this.#pending) {
            return this.#pending;
        }

        this.#state = "disposing";
        this.#pending = Promise.resolve()
            .then(() => dispose(this.resource))
            .finally(() => {
                this.#state = "settled";
                this.#settled?.resolve();
            });

        return this.#pending;
    }
}
