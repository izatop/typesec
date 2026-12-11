import type {Promisify} from "../type.mjs";

type PendingBatch<T> = {items: T[]; completion: PromiseWithResolvers<void>};

/**
 * Collects items for deferred cleanup and runs one batch at a time in enqueue order.
 * Items added during cleanup join the next batch, even if the active batch fails.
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
     * Schedules an item for a later timer turn. The returned promise settles with its batch's cleanup.
     * A cleanup callback may enqueue more items, but awaiting them inside that callback would deadlock.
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
