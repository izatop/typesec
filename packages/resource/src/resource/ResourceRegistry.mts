import {type TaskController, use} from "@typesec/runtime";
import {ApplicationException, assert, AssertionException, fn} from "@typesec/the";

import type {
    FactoryStrategy,
    ResourceCtorFactory,
    ResourceFactory,
    ResourceFunctionFactory,
    ResourceRef,
} from "../interface.mts";
import {PersistentResource} from "./PersistentResource.mts";
import {ResourceContainer} from "./ResourceContainer.mts";
import {ResourceFabric} from "./ResourceFabric.mts";

/**
 * Arguments for registration with a class or a function and an optional reuse policy.
 * A class selects its own policy through a static method.
 *
 * @category resource
 */
export type CreateFactoryArgs<T> =
    | [ctor: ResourceCtorFactory<T>]
    | [factory: ResourceFunctionFactory<T>, strategy?: FactoryStrategy];

/** The registry for each controller that has called `ResourceRegistry.use`. */
const mappings = new WeakMap<TaskController, ResourceRegistry>();

/**
 * Manages resource registrations and container disposal for one task controller.
 * When the controller closes, it disposes the registered containers in reverse order of registration.
 *
 * @category resource
 * @see ResourceRegistry.use
 */
export class ResourceRegistry extends AsyncDisposableStack {
    readonly #registry = new WeakMap<ResourceFactory<any>, ResourceContainer<any>>();

    constructor(controller: TaskController) {
        super();
        controller.use(this);
    }

    /**
     * Resolves a container directly or finds a registered factory by identity in this registry.
     * The container can belong to another registry.
     * An unknown factory causes a synchronous throw. Factory failures reject the returned promise.
     *
     * @category resource
     */
    public resolve<T>(id: ResourceRef<T>): Promise<T> {
        if (id instanceof ResourceContainer) {
            return id.resolve();
        }

        const container = this.#registry.get(id);
        assert(container, new AssertionException("No container registered for this resource"));

        return container.resolve();
    }

    /**
     * Registers a lazy container and adds it to this registry for disposal.
     * Registration throws if the same factory is already registered or the strategy is invalid.
     * The registry treats any constructible function as a class. Use an arrow for a function factory.
     *
     * @category resource
     * @see ResourceRegistry.resolve
     */
    public createFactory<T>(...args: CreateFactoryArgs<T>): ResourceContainer<T> {
        const [factory, strategy] = args;

        assert(!this.#registry.has(factory), new AssertionException("Resource has been already registered"));
        const container = fn.isConstructor(factory)
            ? this.createClassFactory(factory)
            : this.createFunctionFactory(factory, strategy);

        this.#registry.set(factory, this.use(container));

        return container;
    }

    /**
     * Creates an unregistered container from a static `persist` or `factory` method.
     * The method throws synchronously if the class has neither static method.
     * The caller owns disposal of the container.
     *
     * @category resource
     * @see ResourceRegistry.createFactory
     */
    public createClassFactory<T>(ctor: ResourceCtorFactory<T>): ResourceContainer<T> {
        if (ctor.persist) {
            return new PersistentResource(() => ctor.persist());
        }

        if (ctor.factory) {
            return new ResourceFabric(() => ctor.factory());
        }

        throw new ApplicationException("Unexpected resource strategy");
    }

    /**
     * Creates an unregistered container that shares the first successful result by default.
     * Pass `"factory"` to call the function on each request. An unknown strategy causes a throw.
     * The caller owns disposal of the container.
     *
     * @category resource
     * @see ResourceRegistry.createFactory
     */
    public createFunctionFactory<T>(
        factory: ResourceFunctionFactory<T>,
        strategy: FactoryStrategy = "persistent",
    ): ResourceContainer<T> {
        switch (strategy) {
            case "persistent":
                return new PersistentResource(factory);

            case "factory":
                return new ResourceFabric(factory);

            default:
                throw new ApplicationException("Unexpected resource strategy");
        }
    }

    /**
     * Gets or creates the registry for a task controller.
     * The default is the active task controller or the shared runtime outside a task.
     * The `resource` and `resolve` functions always use the shared runtime registry.
     *
     * @category resource
     * @example
     * await using task = runtime().spawn()
     * const stack = ResourceRegistry.use(task).createFactory(() => new AsyncDisposableStack())
     * await stack.resolve() // closes with the task
     * @see resource
     */
    public static use(controller: TaskController = use()) {
        return mappings.getOrInsertComputed(controller, (v) => new this(v));
    }
}
