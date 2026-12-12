import {scheduler} from "node:timers/promises";

import {assert} from "@typesec/the/assert";
import {toAsyncDisposable} from "@typesec/the/disposable";
import {identify} from "@typesec/the/object";
import {task} from "@typesec/the/task";
import type {Fn, Promisify} from "@typesec/the/type";
import {type Tracer, wrap} from "@typesec/tracer";

import {ExitSignals} from "../../const.mjs";
import type {EnvModeType} from "../../env.mjs";
import {AsyncLock} from "../../lib/AsyncLock.mjs";
import {DisposableListener} from "../../lib/DisposableListener.mts";
import {Ref} from "../../lib/Ref.mjs";
import {WeakSequence} from "../../lib/WeakSequence.mts";
import {ResourceStack} from "../../resource/ResourceStack.mjs";
import type {Service, ServiceCtor, ServiceFactory, ServicePrivateCtor} from "../../service/interfaces.mjs";
import {registration} from "../../service/registration.mjs";
import type {ServiceRef} from "../../service/ServiceRef.mjs";
import {heartbeat} from "../heartbeat.mjs";
import {store} from "./hmr.mjs";
import {relayed, ReloadController} from "./ReloadController.mjs";
import {RuntimeClosedException} from "./RuntimeClosedException.mjs";

/**
 * Tracks cleanup batches that already caused a later generation to terminate. The error list identifies each
 * batch.
 */
const routed = new WeakSet<unknown[]>();

/**
 * An `AbortController` that propagates cancellation to its children.
 * The root controller handles `SIGINT` and `SIGTERM` to start an orderly shutdown.
 *
 * @category runtime
 */
export class RuntimeController extends AbortController implements Disposable {
    /**
     * The trace identifier.
     * The default is `lifecycle` for the root or a sequence number for a child.
     *
     * @category runtime
     */
    public readonly id: string;

    readonly #trace: Tracer;
    readonly #parent: RuntimeController | null;
    readonly #children = new Map<AbortController, EventListener>();
    readonly #disposer = new DisposableListener();
    readonly #resources: ResourceStack;
    #published = false;

    // Admission ends once; later cleanup batches may cycle between closing and closed.
    #state:
        | {status: "open"}
        | {status: "closing"; promise: Promise<void>; errors: unknown[]}
        | {status: "closed"; promise: Promise<void>} = {status: "open"};

    static readonly #ref = new Ref(() => new this(null, "lifecycle"));

    private constructor(parent?: RuntimeController | null, id?: string) {
        super();
        this.id = id ?? WeakSequence.increment(RuntimeController).toString();
        this.#trace = wrap(`[runtime] ${this.id}`);
        this.#resources = new ResourceStack(this.id, this.#trace);
        this.#parent = parent ?? null;
        this.#parent?.enqueue(this);
    }

    /**
     * The shared root controller.
     * The first access creates the controller.
     *
     * @category runtime
     */
    public static get lifecycle(): RuntimeController {
        return this.#ref.ensure();
    }

    /**
     * The abort signal for the root controller.
     *
     * @category runtime
     */
    public static get signal(): AbortSignal {
        return this.lifecycle.signal;
    }

    /**
     * Installs the signal handlers for the root controller and returns the controller.
     *
     * @category runtime
     */
    public static start = (): RuntimeController => {
        if (this.#ref.persisted) {
            return this.#ref.ensure();
        }

        this.lifecycle.#trace.log("start()");
        this.signal.throwIfAborted();

        this.lifecycle.#published = true;
        ReloadController.watch(this.lifecycle);

        return this.lifecycle.trap();
    };

    /**
     * Creates a child of the root controller.
     * The root waits for the child to finish its work and cleanup.
     *
     * @category runtime
     */
    public static clone = (id?: string): RuntimeController => {
        this.lifecycle.#trace.log("clone(%s)", id);

        return this.lifecycle.clone(id);
    };

    /**
     * Creates a child that receives the parent abort signal. The parent waits for the child to finish work and
     * cleanup.
     */
    public clone = (id?: string): RuntimeController => {
        return new RuntimeController(this, id);
    };

    /**
     * Checks if this controller is the root controller.
     *
     * @category runtime
     */
    public isLifecycle = (): boolean => {
        return this === RuntimeController.lifecycle;
    };

    /**
     * Checks if the controller is still active.
     *
     * @category runtime
     */
    public isRunning = (): boolean => {
        return !this.signal.aborted;
    };

    /**
     * The runtime mode from `NODE_ENV`.
     * The default is `development`.
     *
     * @category runtime
     */
    public get mode(): EnvModeType | string {
        return process.env["NODE_ENV"] ?? "development";
    }

    /**
     * Checks if `NODE_HMR` is `Y` for hot module replacement.
     *
     * @category runtime
     */
    public get hmr(): boolean {
        return process.env["NODE_HMR"] === "Y";
    }

    /**
     * Waits for the abort signal from this controller.
     * Then the method calls the cleanup function.
     *
     * @category runtime
     */
    public heartbeat = <R extends any = void>(dispose?: Fn<[], R>): Promise<R> => {
        return heartbeat(this).then(dispose);
    };

    /**
     * Checks if the mode is `production`.
     *
     * @category runtime
     */
    public isProduction = (): boolean => {
        return this.mode === "production";
    };

    /**
     * Checks if the mode differs from `production`.
     *
     * @category runtime
     */
    public isNotProduction = (): boolean => {
        return !this.isProduction();
    };

    /**
     * Checks if the mode is `development`.
     *
     * @category runtime
     */
    public isDevelopment = (): boolean => {
        return this.mode === "development";
    };

    /**
     * Checks if the mode is `test`.
     *
     * @category runtime
     */
    public isTest = (): boolean => {
        return this.mode === "test";
    };

    /**
     * Checks if the mode is `stage`.
     *
     * @category runtime
     */
    public isStage = (): boolean => {
        return this.mode === "stage";
    };

    /**
     * Checks that the process uses the specified mode.
     * A different mode causes an exception.
     *
     * @category runtime
     */
    public only = (mode?: EnvModeType, message?: string): void => {
        assert(!mode || mode === this.mode, message ?? `Only available in the ${mode} mode only`);
    };

    /**
     * Runs a task in the asynchronous context of this controller.
     * Nested calls to `runtime.use()` return this controller.
     * The controller stays open after the task.
     * Shutdown waits for the task to finish.
     * If shutdown has started, the method throws `RuntimeClosedException` synchronously.
     * The task does not start.
     *
     * @category runtime
     */
    public run = <R,>(task: Fn<[], Promisify<R>>): Promise<R> => {
        return this.track(() => store.context.run(this, task));
    };

    /**
     * Runs a task with a temporary timer.
     * The timer does not keep the process active for the full task.
     *
     * @category runtime
     * @deprecated Bun limits this timer to 1 ms. The lifecycle signal handlers keep the process active.
     */
    public runWithLock = async <R,>(task: Fn<[], R>): Promise<R> => {
        const lock = setTimeout(() => void 0, Infinity);

        try {
            return await task();
        } finally {
            clearTimeout(lock);
        }
    };

    /**
     * Starts the task synchronously and keeps the resources available until the task finishes.
     * If shutdown has started, the method throws `RuntimeClosedException` synchronously.
     * The task does not start.
     *
     * A task failure rejects the returned promise.
     * It does not cause cleanup to fail.
     * Handle the rejection in the caller.
     *
     * Do not wait for this controller or an ancestor to close inside the task.
     * Shutdown waits for the task to finish.
     *
     * @category runtime
     */
    public track = <R,>(task: Fn<[], Promisify<R>>): Promise<R> => {
        if (this.#state.status !== "open") {
            throw new RuntimeClosedException(this);
        }

        // Closure drains on a later microtask, so registering after the synchronous call is safe.
        const promise = new Promise<R>((resolve) => resolve(task()));
        this.#resources.join(promise);

        return promise.then();
    };

    /**
     * Registers the exit-signal handlers, once per controller.
     *
     * @category runtime
     */
    public trap = (): this => {
        assert(!this.#disposer.disposed, "trap(): controller already disposed");
        this.signal.throwIfAborted();
        assert(
            !ExitSignals.some((signal) => process.listeners(signal).includes(this.terminate)),
            "trap(): already called",
        );

        this.#trace.log("trap(%o)", ExitSignals);
        for (const signal of ExitSignals) {
            process.once(signal, this.terminate);
            this.#disposer.defer(() => process.removeListener(signal, this.terminate));
        }

        const locker = setInterval(() => void 0, 1_000_000_000);
        this.#disposer.defer(() => clearInterval(locker));

        return this;
    };

    /**
     * Starts shutdown.
     * The controller sends the abort signal and removes its signal handlers synchronously.
     *
     * @category runtime
     */
    public override abort = (reason?: unknown): this => {
        this.#trace.log("abort(%s)", reason);
        this.close(reason);

        return this;
    };

    /**
     * Registers a resource once and returns it unchanged.
     * The controller refuses a resource that another controller owns.
     * After shutdown starts, the controller adds new resources to the cleanup queue and throws
     * `RuntimeClosedException`.
     *
     * @category runtime
     */
    public own = <T extends Disposable | AsyncDisposable>(resource: T): T => {
        if (this.#resources.push(resource) && this.#state.status === "closed") {
            this.#startClose();
        }

        if (this.#state.status !== "open") {
            throw new RuntimeClosedException(this);
        }

        return resource;
    };

    /**
     * Releases one resource before shutdown.
     * The method removes the resource from the stack.
     * Repeated calls and `close()` wait for the same cleanup attempt.
     *
     * The controller keeps the resource identity after release.
     * A second registration with the same controller has no effect.
     * Other controllers cannot take ownership of the resource.
     *
     * @category runtime
     */
    public release = (resource: Disposable | AsyncDisposable): Promise<void> => {
        return this.#resources.release(resource);
    };

    /**
     * Returns a promise that resolves after cleanup succeeds or fails.
     * This method does not start cleanup.
     * If this controller does not own the resource, the method returns `undefined`.
     *
     * @category runtime
     * @internal
     */
    public settled = (resource: Disposable | AsyncDisposable): Promise<void> | undefined => {
        return this.#resources.settled(resource);
    };

    /**
     * Registers a service with this controller.
     * Use the returned reference to access the service.
     * A lookup by class still selects the root registration.
     *
     * The factory runs in the context of this controller.
     * The controller refuses an instance that another controller owns.
     * At shutdown, the controller releases the disposable instance once and removes the registration.
     * After shutdown starts, registration throws `RuntimeClosedException`.
     *
     * @category runtime
     * @example const db = scope.service(Database, () => Database.connect(url))
     */
    public service = <T extends Service>(
        ctor: ServiceCtor<NoInfer<T>> | ServicePrivateCtor<NoInfer<T>>,
        value: ServiceFactory<T>,
        lazy = true,
    ): ServiceRef<T> => {
        assert(registration.register, "service(): the service registry is not loaded; import @typesec/core");

        return registration.register(this, ctor, value, lazy);
    };

    /**
     * Registers a callback in the resource stack.
     * After shutdown starts, the controller adds the callback to the cleanup queue and throws
     * `RuntimeClosedException`.
     *
     * @category runtime
     */
    public defer = (cleanup: Fn<[], Promisify<void>>): void => {
        this.own(toAsyncDisposable(cleanup));
    };

    /**
     * Sends the abort signal synchronously.
     * The controller waits for tracked work and child controllers from `clone`.
     * It then releases resources in reverse order.
     * The method returns the promise for the current batch.
     * Registrations after shutdown start a new batch.
     *
     * To observe completion and errors, await `close()` outside the tasks and cleanup callbacks of this
     * controller.
     *
     * After a hot reload, the runtime records cleanup failures from the previous root.
     * The first failure in each batch also terminates the current generation.
     * If `main` is not active, the process exits with code 1.
     *
     * @category runtime
     */
    public close = (reason?: unknown): Promise<void> => {
        return this.#state.status === "open" ? this.#startClose(reason) : this.#state.promise;
    };

    /**
     * Checks if the specified child has a link to this controller.
     *
     * @category runtime
     */
    public has = (child: AbortController): boolean => {
        this.#trace.log("has(%s)", identify(child));

        return this.#children.has(child);
    };

    /**
     * Links the child to the abort signal without a transfer of ownership.
     * If this controller has already sent the signal, the child receives it immediately.
     * The link ends when the child aborts.
     *
     * @category runtime
     */
    public enqueue = (child: AbortController, throwIfAborted = false): this => {
        this.#trace.log("enqueue(%s)", identify(child));

        if (throwIfAborted) {
            assert(!this.signal.aborted, this.#trace.format("enqueue(%s): parent already aborted", identify(child)));
            assert(!child.signal.aborted, this.#trace.format("enqueue(%s): child already aborted", identify(child)));
        }

        if (this.signal.aborted) {
            child.abort(this.#trace.format("enqueue(%s): parent instance already aborted", identify(child)));

            return this;
        }

        if (child.signal.aborted || this.#children.has(child)) {
            return this;
        }

        const onAbort = () => child.abort();
        this.signal.addEventListener("abort", onAbort, {once: true});
        this.#children.set(child, onAbort);
        child.signal.addEventListener("abort", () => this.detach(child), {once: true});

        return this;
    };

    /**
     * Removes the abort link for a child after cancellation.
     * Ownership and pending cleanup stay unchanged.
     *
     * @category runtime
     */
    public detach = (child: AbortController) => {
        this.#trace.log("detach(%s)", identify(child));
        assert(child.signal.aborted, this.#trace.format("detach(%s): child is still running", identify(child)));

        const listener = this.#children.get(child);

        if (listener) {
            this.signal.removeEventListener("abort", listener);
            this.#children.delete(child);
        }
    };

    /**
     * Waits for the specified time.
     * An abort signal ends the wait without an exception.
     *
     * @category runtime
     */
    public wait = (ms: number): Promise<void> => {
        return task.tolerant(scheduler.wait(ms, {signal: this.signal}));
    };

    /**
     * Closes the root controller.
     * If shutdown has already started, this call has no effect.
     * If `main` is active, it controls process exit.
     *
     * Otherwise, the process exits after cleanup.
     * An exit signal has its default effect unless another listener handles it.
     * A different reason or a cleanup failure causes exit code 1.
     *
     * @category runtime
     * @internal
     */
    public terminate = (reason: unknown): void => {
        if (this.#state.status !== "open") {
            return;
        }

        const owned = AsyncLock.has(this);
        const closing = this.close(reason);
        if (owned) {
            return;
        }

        closing.then(
            () => {
                const signal = ExitSignals.find((name) => name === reason);
                if (!signal) {
                    process.exit(1);
                } else if (process.listenerCount(signal) === 0) {
                    process.kill(process.pid, signal);
                }
            },
            (error) => {
                this.#trace.error("shutdown failed: %s", error);
                process.exit(1);
            },
        );
    };

    /** Starts shutdown synchronously. To observe completion and errors, await `close()`. */
    public [Symbol.dispose](): void {
        this.close();
    }

    #startClose(reason?: unknown): Promise<void> {
        assert(this.#state.status !== "closing", "close(): cleanup is already running");

        const firstClose = this.#state.status === "open";
        const errors: unknown[] = [];
        const promise = Promise.resolve().then(async () => {
            while (this.#resources.size) {
                try {
                    await this.#resources.next();
                } catch (error) {
                    this.#fail(errors, error);
                }
            }

            this.#state = {status: "closed", promise};

            if (errors.length === 1) throw errors[0];
            if (errors.length > 1) throw new AggregateError(errors, "Runtime cleanup failed");
        });

        this.#state = {status: "closing", promise, errors};

        // Synchronous disposal starts cleanup without awaiting it; retain the original rejection for close().
        void promise.catch(() => undefined);

        if (this.#parent) {
            this.#parent.#joinChild(promise);
        }

        if (firstClose) {
            // Listener failures are reported by the event target, so abort() itself does not throw.
            // Dispatch aborts every linked child, and each one detaches itself.
            super.abort(reason);

            try {
                this.#disposer.dispose();
            } catch (error) {
                this.#fail(errors, error);
            }

            this.#trace.log("disposed");
        }

        return promise;
    }

    /**
     * Adds the cleanup failure to the batch. After a reload, the previous root also records the error in the
     * trace. The first such failure in each batch terminates the current generation. A child reports failures
     * to its caller and to its parent during parent shutdown. The current root reports failures to callers
     * that wait for `close()`.
     */
    #fail(errors: unknown[], error: unknown): void {
        errors.push(error);

        const current = store.lifecycle;
        if (!this.#published || !current || current === this || (error instanceof Object && relayed.has(error))) {
            return;
        }

        this.#trace.error("cleanup failed: %s", error);
        if (!routed.has(errors)) {
            routed.add(errors);

            // Deferred, so a failure raised while a reload aborts this root leaves the new root to arm its signal traps.
            queueMicrotask(() => current.terminate(error));
        }
    }

    #joinChild(closing: Promise<void>): void {
        this.#resources.join(closing, (error) => {
            if (this.#state.status === "closing") {
                this.#fail(this.#state.errors, error);
            }
        });

        if (this.#state.status === "closed") {
            this.#startClose();
        }
    }
}
