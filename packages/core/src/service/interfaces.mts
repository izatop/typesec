import type {Fn} from "@typesec/the";

import type {ServiceRef} from "./ServiceRef.mjs";

/**
 * A marker interface for service objects.
 *
 * @category service
 */
export interface IService {}

/**
 * A value that the service container can store.
 * The value can require cleanup at shutdown.
 *
 * @category service
 */
export type Service = IService | AsyncDisposable | Disposable;

/**
 * A public constructor used as a service identity.
 *
 * @category service
 */
export type ServiceCtor<T extends Service> = {
    new (...args: any[]): T;
    name: string;
};

/**
 * A class with a private constructor, still usable as a service identity.
 *
 * @category service
 */
export type ServicePrivateCtor<T extends Service> = Function & {
    prototype: T;
    name: string;
};

/**
 * The class or reference that identifies a service.
 *
 * @category service
 */
export type ServiceId<T extends Service> = ServicePrivateCtor<T> | ServiceCtor<T> | ServiceRef<T>;

/**
 * The instance type behind a service identity.
 *
 * @category service
 */
export type ServiceInfer<T> = T extends ServiceId<infer V> ? V : never;

/**
 * A service instance or a factory that returns an instance or a promise.
 * To supply an asynchronous result, use a factory.
 *
 * @category service
 */
export type ServiceFactory<T extends Service> =
    | (T extends {then: (...args: never[]) => unknown} ? never : T)
    | Fn<[], T | PromiseLike<T>>;

/**
 * Options for the constructor identity and the time at which the factory starts.
 *
 * @category service
 */
export type ServiceOptions<T extends Service> = {
    ctor?: ServiceCtor<T>;
    lazy?: boolean;
};

/**
 * A registration that has not produced its instance yet.
 *
 * @category service
 */
export type ServiceStateKnown = {
    known: boolean;
    resolved: false;
};

/**
 * A registration that has not produced its instance yet.
 *
 * @category service
 * @deprecated misspelled, use `ServiceStateKnown`
 */
export type ServiceStateKnonwn = ServiceStateKnown;

/**
 * A registration holding a built instance.
 *
 * @category service
 */
export type ServiceStateResolved<T extends Service> = {
    known: true;
    resolved: true;
    instance: T;
};

/**
 * The registration status of a service and the availability of its instance.
 *
 * @category service
 */
export type ServiceState<T extends Service> = ServiceStateKnown | ServiceStateResolved<T>;
