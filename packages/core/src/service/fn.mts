import {defnify, type Fn, identify} from "@typesec/the";
import {assert} from "@typesec/the/assert";
import {async} from "@typesec/the/async";
import {isAsyncDisposable, isDisposable, toAsyncDisposable} from "@typesec/the/disposable";
import {fn, is} from "@typesec/the/fn";
import {task} from "@typesec/the/task";

import {lifecycle} from "../runtime/controller/lifecycle.mjs";
import {RuntimeClosedException} from "../runtime/controller/RuntimeClosedException.mjs";
import type {RuntimeController} from "../runtime/controller/RuntimeController.mjs";
import {tracer} from "../tracer.mjs";
import {
    type Service,
    type ServiceCtor,
    type ServiceFactory,
    type ServiceId,
    type ServiceOptions,
    type ServicePrivateCtor,
    type ServiceState,
} from "./interfaces.mjs";
import {PendingError} from "./PendingError.mjs";
import {PendingService} from "./PendingService.mjs";
import {PendingServiceList} from "./PendingServiceList.mjs";
import {registration} from "./registration.mjs";
import {ServiceEntry} from "./ServiceEntry.mjs";
import {ServiceRef} from "./ServiceRef.mjs";

const entries = new Map<ServiceRef<any>, ServiceEntry<any>>();

// The root's registrations that build at once, in registration order, which `main` and a top-level `runtime.run` wait
// for before their task.
const eager = new Set<ServiceEntry<any>>();

const latest = new WeakMap<ServiceCtor<any> | ServicePrivateCtor<any>, ServiceRef<any>>();

// The factory's own result behind each build, which still carries the instance when a closing owner refuses it.
const results = new WeakMap<Promise<Service>, Promise<Service>>();

/**
 * Registers a value without a class of its own.
 * The function creates a class to identify the registration.
 *
 * @category service
 * @example define("config", () => loadConfig())
 */
export function define<T extends Service>(
    name: string,
    factory: ServiceFactory<T>,
    options?: ServiceOptions<NoInfer<T>>,
): ServiceRef<T> {
    const ctor = options?.ctor ?? (fn.named(name, class {}) as ServiceCtor<T>);

    return service(ctor, factory, options?.lazy);
}

/**
 * Registers a service by class.
 * Supply a factory or an instance.
 * A factory can return an instance or a promise.
 * Do not supply a promise or a thenable directly.
 *
 * The first request starts a lazy factory.
 * With `lazy: false`, the factory starts immediately.
 * The entry task in `main` and calls to `runtime.run` outside a controller wait for this build.
 * The build must finish independently of the task.
 *
 * The factory always runs on the root controller for the generation.
 * The root owns each disposable instance and releases it once at shutdown.
 * After shutdown starts, registration throws `RuntimeClosedException`.
 * The runtime discards late results and releases any disposable resources in them.
 *
 * @category service
 * @example service(Database, () => Database.connect(url))
 */
export function service<T extends Service>(
    ctor: ServiceCtor<NoInfer<T>> | ServicePrivateCtor<NoInfer<T>>,
    value: ServiceFactory<T>,
    lazy = true,
): ServiceRef<T> {
    return register(lifecycle, ctor, value, lazy);
}

/**
 * Registers a service with its owner. The `service` function uses the root and `controller.service` can use a
 * child. Only root registrations support lookup by class. Use the reference for a child registration. Child
 * cleanup removes the registration.
 */
function register<T extends Service>(
    owner: RuntimeController,
    ctor: ServiceCtor<NoInfer<T>> | ServicePrivateCtor<NoInfer<T>>,
    value: ServiceFactory<T>,
    lazy: boolean,
): ServiceRef<T> {
    assert(owner.isRunning(), () => new RuntimeClosedException(owner));
    assert(
        !async.isThenable(value),
        `Service ${identify(ctor)} is registered with a promise or thenable; pass a factory`,
    );

    const ref = new ServiceRef(ctor);
    const entry = new ServiceEntry(value, owner);

    // Owned before the instance, so the child forgets the entry only after disposing what the entry holds.
    const forget = owner === lifecycle ? undefined : owner.own(toAsyncDisposable(() => forgetAfter(ref, entry)));

    // A value is adopted before it is recorded; a refused one takes its cleanup back and leaves nothing behind.
    if (!is(value, "function")) {
        try {
            entry.instance = adopt(entry, value as T);
        } catch (reason) {
            if (forget) void owner.release(forget);

            throw reason;
        }
    }

    entries.set(ref, entry);
    if (owner === lifecycle) {
        latest.set(ctor, ref);
    }

    if (is(value, "function") && !lazy) {
        if (owner === lifecycle) eager.add(entry);
        kickoff(ref);
    }

    return ref;
}

registration.register = register;

/**
 * Waits for current eager builds on the root. The function includes earlier failures and reports the first
 * failure in registration order. It does not start new builds.
 */
async function warmup(): Promise<void> {
    const builds = [...eager].flatMap((entry) => (entry.pending ? [entry.pending] : []));
    for (const outcome of await Promise.allSettled(builds)) {
        if (outcome.status === "rejected") throw outcome.reason;
    }
}

registration.warmup = warmup;

/**
 * Removes the service instance and asks its owner to release it.
 * Await the returned promise to detect cleanup failures.
 * Concurrent calls share one release attempt.
 * If there is no resource to release, the promise resolves immediately.
 * An unknown reference causes a rejection.
 *
 * The next request waits for release before it starts a new build.
 * All registrations with the same owner and instance lose that instance.
 * A value registration has no factory and cannot create another instance.
 *
 * A pending build still returns its result to existing callers.
 * The owner releases the result without a cache update.
 * This function also clears a previous build failure so the next request can try again.
 *
 * Do not resolve or unload a service from its own factory or cleanup function.
 * An indirect call through another service can also make the operation wait for itself.
 *
 * @category service
 */
export async function unload<T extends Service>(ref: ServiceId<T>): Promise<void> {
    const entry = entries.get(ensureRef(ref));
    if (entry?.instance) {
        drop(entry.owner, entry.instance);
    } else if (entry?.pending) {
        const build = entry.pending;
        entry.pending = undefined;

        // A closing owner still took the result before refusing it, so it is released from the factory's own result;
        // any other failure, such as a factory failure or another controller's instance, leaves nothing of ours.
        holdRelease(
            entry,
            build.then(
                (instance) => drop(entry.owner, instance),
                (reason) =>
                    reason instanceof RuntimeClosedException
                        ? results.get(build)!.then(
                              (instance) => drop(entry.owner, instance),
                              () => undefined,
                          )
                        : undefined,
            ),
        );
    }

    return entry?.releasing;
}

/**
 * Returns the reference for a service identifier.
 * The service must have a registration.
 *
 * @category service
 */
export function ensureRef<T extends Service>(id: ServiceId<T>): ServiceRef<T> {
    const ref = ServiceRef.is(id) ? id : latest.get(id);
    assert(ref, `Unknown service reference ${id}`);

    return ref;
}

/**
 * Reports the registration and instance status of a service.
 *
 * @category service
 */
export function state<T extends Service>(ref: ServiceId<T>): ServiceState<T> {
    const entry = entries.get(ensureRef(ref));
    if (!entry) {
        return {known: false, resolved: false};
    }

    return entry.instance ? {known: true, instance: entry.instance, resolved: true} : {known: true, resolved: false};
}

/**
 * Reads services synchronously.
 * If any services are pending, the function throws one `PendingServiceList` for all of them.
 *
 * @category service
 * @deprecated Use `await resolve()`. Only `locator` handles the retry after a pending service error.
 */
export function syncArray<T1 extends Service, T2 extends Service>(t1: ServiceId<T1>, t2: ServiceId<T2>): [T1, T2];
export function syncArray<T1 extends Service, T2 extends Service, T3 extends Service>(
    t1: ServiceId<T1>,
    t2: ServiceId<T2>,
    t3: ServiceId<T3>,
): [T1, T2, T3];
export function syncArray<T1 extends Service, T2 extends Service, T3 extends Service, T4 extends Service>(
    t1: ServiceId<T1>,
    t2: ServiceId<T2>,
    t3: ServiceId<T3>,
    t4: ServiceId<T4>,
): [T1, T2, T3, T4];
export function syncArray<T extends Service>(...refs: ServiceId<T>[]): T[] {
    const catches: PendingService<T>[] = [];
    const services: T[] = [];
    for (const ref of refs) {
        try {
            services.push(sync(ref));
        } catch (reason) {
            if (reason instanceof PendingService) {
                catches.push(reason);
            } else {
                throw reason;
            }
        }
    }

    if (catches.length > 0) {
        throw new PendingServiceList(catches);
    }

    return services;
}

/**
 * Reads a service synchronously.
 * If the instance is pending, the function throws `PendingService`.
 * The `locator` function waits for the instance and tries again.
 *
 * @category service
 * @deprecated Use `await resolve()`. Only `locator` handles the retry after a pending service error.
 */
export function sync<T extends Service>(ref: ServiceId<T>): T {
    ref = ensureRef(ref);
    const name = identify(ref.ctor);
    const instance = entries.get(ref)?.instance;
    tracer.log("sync( <%s> ): %s", name, instance !== undefined);
    if (!instance) {
        tracer.log("throw PendingService( <%s> )", name);
        throw new PendingService(ref, resolve(ref));
    }

    return instance;
}

/**
 * Resolves a list of services concurrently.
 *
 * @category service
 */
export function resolveArray<T extends Service>(...refs: ServiceId<T>[]): Promise<T[]> {
    return Promise.all(refs.map((ref) => resolve(ref)));
}

/**
 * Gets one or more services.
 * The first request builds each instance and stores it in the cache.
 * A factory failure keeps its original reason until `unload` clears it.
 *
 * If shutdown starts during a build, the owner releases the late result if possible and discards it.
 * The current request and later requests reject with `RuntimeClosedException`.
 *
 * If `unload` removes a pending build, existing callers still receive its result.
 * The next request starts a new build.
 * A request for an unloaded value without a factory fails.
 *
 * @category service
 * @example const [db, cache] = await resolve(Database, Cache)
 */
export function resolve<T extends Service>(ref: ServiceId<T>): Promise<T>;
export function resolve<T1 extends Service, T2 extends Service>(
    t1: ServiceId<T1>,
    t2: ServiceId<T2>,
): Promise<[T1, T2]>;
export function resolve<T1 extends Service, T2 extends Service, T3 extends Service>(
    t1: ServiceId<T1>,
    t2: ServiceId<T2>,
    t3: ServiceId<T3>,
): Promise<[T1, T2, T3]>;
export function resolve<T1 extends Service, T2 extends Service, T3 extends Service, T4 extends Service>(
    t1: ServiceId<T1>,
    t2: ServiceId<T2>,
    t3: ServiceId<T3>,
    t4: ServiceId<T4>,
): Promise<[T1, T2, T3, T4]>;
export function resolve<
    T1 extends Service,
    T2 extends Service,
    T3 extends Service,
    T4 extends Service,
    T5 extends Service,
>(
    t1: ServiceId<T1>,
    t2: ServiceId<T2>,
    t3: ServiceId<T3>,
    t4: ServiceId<T4>,
    t5: ServiceId<T5>,
): Promise<[T1, T2, T3, T4, T5]>;
export function resolve<
    T1 extends Service,
    T2 extends Service,
    T3 extends Service,
    T4 extends Service,
    T5 extends Service,
    T6 extends Service,
>(
    t1: ServiceId<T1>,
    t2: ServiceId<T2>,
    t3: ServiceId<T3>,
    t4: ServiceId<T4>,
    t5: ServiceId<T5>,
    t6: ServiceId<T5>,
): Promise<[T1, T2, T3, T4, T5, T6]>;
export async function resolve<T extends Service>(...refs: [ServiceId<T>, ...ServiceId<T>[]]): Promise<T | T[]> {
    if (refs.length > 1) {
        return resolveArray(...refs);
    }

    const ref = ensureRef(refs[0]);
    const name = identify(ref.ctor);

    const entry = entries.get(ref);

    // A release still in flight finishes first; its failure belongs to the unload caller.
    if (entry?.releasing) {
        await task.tolerant(entry.releasing);
    }

    tracer.log("resolve( <%s> ): %d", name, entry?.instance !== undefined);
    if (entry?.instance) {
        return entry.instance;
    }

    assert(entry, `Unknown service ${name}`);

    const value = entry.factory;
    assert(is(value, "function"), `Service ${identify(ref.ctor)} was unloaded and has no factory`);

    tracer.log("factory( <%s> ): %d", name, entry.pending !== undefined);
    if (!entry.pending) {
        const result = entry.owner.run(() => defnify(value));
        const build: Promise<T> = result.then((instance) => {
            tracer.log("register( <%s> )", name);
            const owned = adopt(entry, instance);
            assert(entry.owner.isRunning(), () => new RuntimeClosedException(entry.owner));

            // An unload during the build dropped it: the result goes to its callers and its release, not the entry.
            if (entry.pending === build) {
                entry.instance = owned;
                entry.pending = undefined;
            }

            return owned;
        });

        results.set(build, result);
        entry.pending = build;
    }

    return entry.pending;
}

/**
 * Removes the instance from all registrations with the same owner. Each registration shares one cleanup
 * attempt. Other owners keep their registrations because they cannot share a disposable instance.
 */
function drop<T extends Service>(owner: RuntimeController, instance: T): Promise<void> | undefined {
    const attempt = isDisposable(instance) || isAsyncDisposable(instance) ? owner.release(instance) : undefined;
    for (const entry of entries.values()) {
        if (entry.owner === owner && entry.instance === instance) {
            entry.instance = undefined;
            if (attempt) holdRelease(entry, attempt);
        }
    }

    return attempt;
}

/**
 * Removes the child registration after disposal of its instance. If the child already owned the instance,
 * disposal can occur later. The registration waits for disposal without a delay to other cleanup work.
 */
function forgetAfter<T extends Service>(ref: ServiceRef<T>, entry: ServiceEntry<T>): void {
    const instance = entry.instance;

    // Settling happens inside the instance entry's own cleanup, so the delete runs before the drain resumes.
    const disposal = isDisposable(instance) || isAsyncDisposable(instance) ? entry.owner.settled(instance) : undefined;
    if (disposal) {
        void disposal.then(() => entries.delete(ref));
    } else {
        entries.delete(ref);
    }
}

/** Stores the release promise until completion. The entry handles any rejection. */
function holdRelease(entry: ServiceEntry<any>, releasing: Promise<void>): void {
    const clear = () => {
        if (entry.releasing === releasing) entry.releasing = undefined;
    };

    entry.releasing = releasing;
    releasing.then(clear, clear);
}

/** Asks the owner to release the disposable instance once. Other values require no cleanup. */
function adopt<T extends Service>(entry: ServiceEntry<T>, instance: T): T {
    return isDisposable(instance) || isAsyncDisposable(instance) ? entry.owner.own(instance) : instance;
}

/** Starts an eager build. The entry keeps any failure for the first call to `resolve`. */
function kickoff<T extends Service>(ref: ServiceRef<T>): void {
    resolve(ref).catch((reason) => tracer.error("kickoff( <%s> )", identify(ref.ctor), reason));
}

/**
 * Calls a function that reads services with `sync`.
 * If a service is pending, `locator` waits for it and calls the function again.
 *
 * @category service
 * @deprecated Use `await resolve()` in the handler. Each retry runs the complete function again.
 * @example await locator(() => handle({context, request}))
 */
export async function locator<F extends Fn<[], any>>(fn: F): Promise<ReturnType<F>> {
    const id = identify(fn);
    tracer.log("locator( <%s> )", id);

    try {
        tracer.log("await %s()", id);
        return await fn();
    } catch (reason) {
        if (reason instanceof PendingError) {
            tracer.log("await PendingError<%s>", id);
            await reason;

            tracer.log("repeat <%s>", id);
            return await fn();
        }

        throw reason;
    }
}
