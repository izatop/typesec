/**
 * Runs one operation at a time for each key.
 * Callers with the same key share the pending promise.
 *
 * @category async
 */
export class AsyncLock {
    private static readonly map = new WeakMap<WeakKey, Promise<unknown>>();

    /**
     * Starts the factory for a key or returns the pending operation for that key.
     *
     * @category async
     */
    public static acquire<T>(key: WeakKey, factory: (release: () => void) => Promise<T>): Promise<T> {
        return this.map.getOrInsertComputed(key, () =>
            factory(() => this.release(key)).finally(() => this.release(key)),
        ) as Promise<T>;
    }

    /**
     * Checks if an operation is in progress for the key.
     *
     * @category async
     */
    public static has(key: WeakKey) {
        return this.map.has(key);
    }

    private static release(key: WeakKey): void {
        this.map.delete(key);
    }
}
