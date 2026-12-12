import type {Fn} from "@typesec/the";

import {Ref, type RefReturn} from "./Ref.mjs";

/**
 * Supplies a value or a promise on first use and on each refresh.
 * `T` is the return type.
 *
 * @category cache
 */
export type CacheUpdater<T> = Fn<[], T>;

/**
 * Stores the result of an updater.
 * The updater can return a value, a promise or a thenable.
 * Concurrent calls to `ensure` share one pending promise.
 * If the updater fails, the cache stores the error.
 * Use `listen` to refresh the cache from an asynchronous iterator.
 *
 * @category cache
 * @example PersistCache.create(() => 42).ensure()
 * @example await PersistCache.create(async () => 42).ensure()
 */
export class PersistCache<T> {
    readonly #ref: Ref<T>;

    /** Creates an empty cache. The first request calls the synchronous or asynchronous updater. */
    constructor(updater: CacheUpdater<T>) {
        this.#ref = new Ref(updater);
    }

    /**
     * Creates a cache.
     * TypeScript infers `T` from the return type of the updater.
     *
     * @category cache
     */
    public static create<T>(updater: CacheUpdater<T>): PersistCache<T> {
        return new this(updater);
    }

    /**
     * Indicates if the cache contains a value or a pending promise.
     * An empty cache or an error gives `false`.
     *
     * @category cache
     */
    public isPersisted(): boolean {
        return this.#ref.persisted;
    }

    /**
     * Starts a refresh for each item from the iterator.
     * The method does not wait for the updater.
     * If the updater fails, `ensure` throws the stored error.
     *
     * @category cache
     */
    public async listen(iterator: AsyncIteratorObject<unknown>) {
        for await (const _ of iterator) {
            this.#ref.update();
        }
    }

    /**
     * Calls the updater on first use.
     * Returns the pending promise or the stored value.
     * If the cache contains an error, the method throws it synchronously.
     *
     * @category cache
     */
    public ensure(): RefReturn<T> {
        return this.#ref.ensure();
    }
}
