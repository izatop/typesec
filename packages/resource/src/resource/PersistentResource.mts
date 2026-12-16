import {Ref} from "@typesec/the/async";

import type {ResourceFunctionFactory} from "../interface.mts";
import {ResourceContainer} from "./ResourceContainer.mts";

/**
 * Shares pending work and caches the first successful resource for this container.
 * The next request retries the factory after a failure.
 *
 * @category resource
 * @see ResourceFabric
 */
export class PersistentResource<T> extends ResourceContainer<T> {
    readonly #ref = new Ref<Promise<T>>();

    /**
     * Calls the factory only if the container has no pending or successful result.
     * Use `resolve` to track disposable results.
     *
     * @category resource
     * @see ResourceContainer.resolve
     */
    public override async factory(factory: ResourceFunctionFactory<T>): Promise<T> {
        if (!this.#ref.persisted) {
            this.#ref.replace(Promise.try<T>(factory));
        }

        return this.#ref.ensure();
    }
}
