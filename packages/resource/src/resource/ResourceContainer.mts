import type {DisposableList} from "@typesec/the";
import {dispose, isAnyDisposable} from "@typesec/the/disposable";

import type {ResourceFunctionFactory} from "../interface.mts";

/**
 * Tracks disposable resources until the container closes.
 * Disposal starts cleanup for each distinct object once and waits for all successful cleanups.
 * A cleanup failure rejects disposal.
 *
 * @category resource
 */
export abstract class ResourceContainer<T> extends AsyncDisposableStack {
    readonly #factory: ResourceFunctionFactory<T>;
    readonly #disposables = new Set<DisposableList>();

    constructor(factory: ResourceFunctionFactory<T>) {
        super();
        this.#factory = factory;
        this.defer(async () => {
            const pending = [];
            for (const disposable of this.#disposables.values()) {
                pending.push(Promise.try(() => dispose(disposable)));
            }

            await Promise.all(pending);
        });
    }

    /**
     * Gets a resource according to the reuse policy and tracks it for disposal.
     * If the factory throws or returns a rejected promise, this method rejects.
     *
     * @category resource
     * @see PersistentResource
     * @see ResourceFabric
     */
    public async resolve(): Promise<T> {
        const resource = await this.factory(this.#factory);
        if (isAnyDisposable(resource) && !this.#disposables.has(resource)) {
            this.#disposables.add(resource);
        }

        return resource;
    }

    protected abstract factory(factory: ResourceFunctionFactory<T>): Promise<T>;
}
