import {runtime} from "@typesec/runtime";

import type {ResourceRef} from "./interface.mts";
import {ResourceContainer} from "./resource/ResourceContainer.mts";
import {type CreateFactoryArgs, ResourceRegistry} from "./resource/ResourceRegistry.mts";

/**
 * Registers a lazy resource in the shared runtime registry.
 * Use an arrow function to share the first successful result by default.
 * Pass `"factory"` to call the function on each request.
 * For a constructor, supply a static `persist` or `factory` method.
 * Registration throws synchronously if the factory is already registered or the strategy is invalid.
 *
 * @category resource
 * @example
 * const db = resource(() => new Bun.SQL({ max: 5 })) // shared, closes with the runtime
 * let calls = 0
 * const counter = resource(() => ++calls, "factory")
 * await resolve(counter) // 1
 * await resolve(counter) // 2
 * @see resolve
 */
export function resource<T>(...args: CreateFactoryArgs<T>): ResourceContainer<T> {
    const registry = ResourceRegistry.use(runtime());

    return registry.createFactory(...args);
}

/**
 * Resolves a container directly or looks up a factory in the shared runtime registry.
 * An unregistered factory causes a synchronous throw.
 * If the factory fails or the container is closed, the returned promise rejects.
 *
 * @category resource
 * @example
 * const create = () => ({ ready: true })
 * const container = resource(create)
 * const first = await resolve(create)
 * first === await resolve(container) // true
 * @see resource
 */
export function resolve<T>(id: ResourceRef<T>): Promise<T> {
    const registry = ResourceRegistry.use(runtime());

    return registry.resolve(id);
}
