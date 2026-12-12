import type {RuntimeController} from "../runtime/controller/RuntimeController.mjs";
import type {Service, ServiceFactory} from "./interfaces.mjs";

/**
 * The factory, owner and current state of a service registration.
 *
 * @category service
 * @internal
 */
export class ServiceEntry<T extends Service> {
    /**
     * The factory that creates the instance.
     *
     * @category service
     */
    public readonly factory: ServiceFactory<T>;

    /**
     * The controller that supplies the context and abort signal for the factory.
     *
     * @category service
     */
    public readonly owner: RuntimeController;

    /**
     * The current instance.
     * The call to `unload` removes it.
     *
     * @category service
     */
    public instance?: T;

    /**
     * The promise for the current build.
     *
     * @category service
     */
    public pending?: Promise<T>;

    /**
     * The pending release.
     * Concurrent calls to `unload` share this operation.
     * A new build waits for it to finish.
     *
     * @category service
     */
    public releasing?: Promise<void>;

    /** Records a registration without building anything. */
    constructor(factory: ServiceFactory<T>, owner: RuntimeController) {
        this.factory = factory;
        this.owner = owner;
    }
}
