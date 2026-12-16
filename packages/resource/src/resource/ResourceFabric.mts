import type {ResourceFunctionFactory} from "../interface.mts";
import {ResourceContainer} from "./ResourceContainer.mts";

/**
 * Calls the resource factory on every request, including concurrent requests.
 *
 * @category resource
 * @see PersistentResource
 */
export class ResourceFabric<T> extends ResourceContainer<T> {
    /**
     * Runs the supplied factory once and converts a synchronous throw to a rejected promise.
     * Use `resolve` to track disposable results.
     *
     * @category resource
     * @see ResourceContainer.resolve
     */
    public override async factory(factory: ResourceFunctionFactory<T>): Promise<T> {
        return Promise.try<T>(factory);
    }
}
