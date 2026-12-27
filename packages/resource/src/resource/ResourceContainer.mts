import {assert, AssertionException, type DisposableList} from "@typesec/the";
import {dispose, isAnyDisposable} from "@typesec/the/disposable";

import type {ResourceFunctionFactory} from "../interface.mts";

/**
 * Tracks disposable resources until the container closes.
 * Disposal starts cleanup for each distinct object once and waits for all cleanups.
 * If one cleanup fails, disposal rejects with its error. Several failures give an `AggregateError`.
 *
 * @category resource
 */
export abstract class ResourceContainer<T> extends AsyncDisposableStack {
    readonly #factory: ResourceFunctionFactory<T>;
    readonly #disposables = new Set<DisposableList>();
    #released = false;

    constructor(factory: ResourceFunctionFactory<T>) {
        super();
        this.#factory = factory;
        this.defer(async () => {
            this.#released = true;

            const pending = [];
            for (const disposable of this.#disposables.values()) {
                pending.push(Promise.try(() => dispose(disposable)));
            }

            const results = await Promise.allSettled(pending);
            const errors = results.filter((result) => result.status === "rejected").map(({reason}) => reason);

            if (errors.length > 0) {
                throw errors.length === 1 ? errors[0] : new AggregateError(errors, "Failed to release resources");
            }
        });
    }

    /**
     * Gets a resource according to the reuse policy and tracks it for disposal.
     * If the factory throws or returns a rejected promise, this method rejects.
     * It also rejects after disposal of the container. If the factory finishes after disposal,
     * the container releases the new resource and does not return it.
     *
     * @category resource
     * @see PersistentResource
     * @see ResourceFabric
     */
    public async resolve(): Promise<T> {
        this.#assertActive();

        const resource = await this.factory(this.#factory);
        if (isAnyDisposable(resource) && !this.#disposables.has(resource)) {
            this.#disposables.add(resource);

            if (this.#released) {
                await dispose(resource);
            }
        }

        this.#assertActive();

        return resource;
    }

    #assertActive(): void {
        assert(!this.disposed, new AssertionException("Resource container has been disposed"));
    }

    /**
     * Applies the reuse policy of a subclass to the supplied factory.
     *
     * @category resource
     */
    protected abstract factory(factory: ResourceFunctionFactory<T>): Promise<T>;
}
