import type {RuntimeController} from "../runtime/controller/RuntimeController.mjs";
import type {Service, ServiceCtor, ServiceFactory, ServicePrivateCtor} from "./interfaces.mjs";
import type {ServiceRef} from "./ServiceRef.mjs";

/**
 * Registers a service owned by a controller.
 *
 * @category service
 * @internal
 */
export type Register = <T extends Service>(
    owner: RuntimeController,
    ctor: ServiceCtor<NoInfer<T>> | ServicePrivateCtor<NoInfer<T>>,
    value: ServiceFactory<T>,
    lazy: boolean,
) => ServiceRef<T>;

/**
 * Provides hooks to register services and wait for eager builds.
 * The service registry installs these hooks when it loads.
 * The runtime uses the hooks to avoid a circular import that would start the root before controller
 * initialization.
 *
 * @category service
 * @internal
 */
export const registration: {register?: Register; warmup?: () => Promise<void>} = {};
