import type {Promisify} from "../type.mjs";

type PendingBatch<T> = {items: T[]; completion: PromiseWithResolvers<void>};

/**
 * Collects items for deferred cleanup.
 * Each batch keeps the input order.
 * Items that arrive during cleanup go to the next batch, even if cleanup fails.
 *
 * @category async
 * @example const files = new DeferredBatch<string>((paths) => removeFiles(paths));
 */
export class DeferredBatch<T> {
    readonly #cleanup: (items: readonly T[]) => Promisify<void>;
    #pending: PendingBatch<T> | undefined;
    #running = false;

    constructor(cleanup: (items: readonly T[]) => Promisify<void>) {
        this.#cleanup = cleanup;
    }

    /**
     * Adds an item to a batch for later cleanup.
     * The returned promise has the outcome of that batch.
     * A cleanup callback can add more items.
     * Do not wait for the next batch inside the callback.
     * The next batch cannot start until the callback finishes.
     *
     * @category async
     */
    public enqueue(item: T): Promise<void> {
        if (!this.#pending) {
            this.#pending = {items: [], completion: Promise.withResolvers<void>()};
            if (!this.#running) this.#schedule(this.#pending);
        }
        this.#pending.items.push(item);
        return this.#pending.completion.promise;
    }

    #schedule(batch: PendingBatch<T>): void {
        setTimeout(async () => {
            this.#pending = undefined;
            this.#running = true;
            try {
                await this.#cleanup(batch.items);
                batch.completion.resolve();
            } catch (reason) {
                batch.completion.reject(reason);
            } finally {
                this.#running = false;
                if (this.#pending) this.#schedule(this.#pending);
            }
        }, 0);
    }
}
