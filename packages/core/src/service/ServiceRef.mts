import type {Service, ServiceCtor, ServiceId, ServicePrivateCtor} from "./interfaces.mjs";

const ServiceRefSymbol = Symbol();

/**
 * A reference to one registration that `service` returns.
 *
 * @category service
 */
export class ServiceRef<T extends Service> {
    readonly [ServiceRefSymbol] = true;

    readonly #ctor: ServiceCtor<T> | ServicePrivateCtor<T>;

    constructor(ctor: ServiceCtor<T> | ServicePrivateCtor<T>) {
        this.#ctor = ctor;
    }

    /**
     * The constructor for the service registration.
     *
     * @category service
     */
    public get ctor(): ServiceCtor<T> | ServicePrivateCtor<T> {
        return this.#ctor;
    }

    /**
     * Checks if a service identifier is a reference.
     *
     * @category service
     */
    public static is<T extends Service>(id: ServiceId<T>): id is ServiceRef<T> {
        return id instanceof this;
    }
}
