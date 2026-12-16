import type {Constructor, Fn, Promisify} from "@typesec/the";

import type {ResourceContainer} from "./resource/ResourceContainer.mts";

/**
 * The static method that selects how a class creates resource instances.
 * Use `persist` to share an instance or `factory` to request one on each call.
 *
 * @category resource
 */
export type ResourceCtorProps<T> =
    | {
          factory: () => Promisify<T>;
          persist?: undefined;
      }
    | {
          persist: () => Promisify<T>;
          factory?: undefined;
      };

/**
 * A function that returns a resource or a promise for it.
 * Use an arrow function so the registry treats it as a function factory.
 *
 * @category resource
 */
export type ResourceFunctionFactory<T> = Fn<[], Promisify<T>>;
/**
 * A class with a static `persist` or `factory` method that supplies its instances.
 * The registry calls the method on the class. The method controls construction.
 *
 * @category resource
 */
export type ResourceCtorFactory<T> = Constructor<T, any[], ResourceCtorProps<T>>;

/**
 * The reuse policy for a function factory.
 * `persistent` shares the first successful result. `factory` calls the function on each request.
 *
 * @category resource
 */
export type FactoryStrategy = "persistent" | "factory";

/**
 * A function or class that serves as the registration key for a resource.
 *
 * @category resource
 */
export type ResourceFactory<T> = ResourceFunctionFactory<T> | ResourceCtorFactory<T>;

/**
 * A registered factory or a container that can resolve a resource directly.
 *
 * @category resource
 * @see ResourceRegistry.resolve
 */
export type ResourceRef<T> = ResourceFactory<T> | ResourceContainer<T>;
