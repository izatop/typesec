import {scheduler} from "node:timers/promises";

import {assert, AssertionException, type Fn, isWeakKey, type Promisify, type Task, type TaskResult} from "@typesec/the";
import {async} from "@typesec/the/async";

import {als} from "../als.mts";
import {Heartbeat} from "./Heartbeat.mts";

/**
 * The depth of a task in the controller tree and its serial number among siblings.
 * Both numbers start at zero. The optional label names the task in task paths.
 *
 * @category runtime
 */
export type TaskStack = Readonly<{level: number; serial: number; label?: string}>;

type TaskFrame = {readonly stack: TaskStack; readonly parent?: TaskFrame};

const origins = new WeakMap<WeakKey, TaskFrame>();

/**
 * Tracks child tasks and manages the cancellation signal and resources for a task.
 *
 * @category runtime
 */
export class TaskController extends AsyncDisposableStack {
    readonly #ac = new AbortController();
    readonly #children = new Set<TaskController>();
    readonly #frame: TaskFrame;
    #spawns = 0;

    protected constructor(parent?: TaskController, label?: string) {
        super();

        const level = parent ? parent.stack.level + 1 : 0;
        const serial = parent ? parent.#spawns : 0;
        const stack = Object.freeze(label === undefined ? {level, serial} : {level, serial, label});
        this.#frame = {stack, parent: parent ? parent.#frame : undefined};
    }

    /**
     * Formats the path of the first task that threw or rejected with this reason.
     * Returns `undefined` for unknown reasons and values that cannot be weak keys.
     *
     * @category runtime
     */
    public static getPath(reason: unknown): string | undefined {
        let frame = isWeakKey(reason) ? origins.get(reason) : undefined;
        if (!frame) {
            return undefined;
        }

        const path: string[] = [];
        while (frame) {
            const {level, serial, label} = frame.stack;
            const position = `[${level}, ${serial}]`;
            path.push(label ? `${label} ${position}` : position);
            frame = frame.parent;
        }

        return path.reverse().join(" -> ");
    }

    /**
     * Returns the number of direct child controllers that are still active.
     *
     * @category runtime
     */
    public get size(): number {
        return this.#children.size;
    }

    /**
     * Returns the depth and sibling number of this controller at creation.
     *
     * @category runtime
     */
    public get stack(): TaskStack {
        return this.#frame.stack;
    }

    /**
     * Returns the signal that cancels waits on this controller.
     *
     * @category runtime
     */
    public get signal(): AbortSignal {
        return this.#ac.signal;
    }

    /**
     * Creates a heartbeat that this controller disposes during cleanup.
     * Use a separate heartbeat for each group of watches you want to resolve together.
     *
     * @category runtime
     * @see Heartbeat.watch
     */
    public heartbeat(): Heartbeat {
        return new Heartbeat(this);
    }

    /**
     * Returns `true` if this controller is its own parent.
     * A child controller returns `false`.
     *
     * @category runtime
     */
    public hasParent(): boolean {
        return this.#frame.parent === undefined;
    }

    /**
     * Creates a child controller with an optional label for task paths.
     * The parent tracks the child until disposal.
     *
     * @category runtime
     */
    public spawn(label?: string): TaskController {
        const child = new TaskController(this, label);
        this.#children.add(child);
        this.#spawns++;

        child.defer(() => {
            this.#children.delete(child);

            if (0 === this.#children.size) {
                this.#spawns = 0;
            }
        });

        return child;
    }

    /**
     * Runs a task in a new child context.
     * The method disposes of the task result and the child before it returns.
     *
     * @category runtime
     */
    public async run<A extends unknown[], R extends TaskResult, T extends Task<A, R>>(fn: T, ...args: A): Promise<R> {
        this.livenessAssertion();

        await using ads = new AsyncDisposableStack();
        const child = ads.use(this.spawn());

        return ads.use(await this.with(() => fn(...args), child));
    }

    /**
     * Calls a function in the specified asynchronous context.
     * The default context is this controller.
     *
     * @category runtime
     */
    public with<R>(fn: Fn<[], Promisify<R>>, context?: TaskController): Promisify<R> {
        const active = context ?? this;
        try {
            const result = als.run(active, fn);
            if (async.isThenable(result)) {
                return Promise.resolve(result).catch((reason) => {
                    active.#track(reason);
                    throw reason;
                });
            }

            return result;
        } catch (reason) {
            active.#track(reason);
            throw reason;
        }
    }

    /**
     * Waits for the specified number of milliseconds.
     * If the controller receives an abort signal, the promise rejects.
     *
     * @category runtime
     */
    public wait(delay: number): Promise<void> {
        return scheduler.wait(delay, {signal: this.signal});
    }

    /**
     * Sends an abort signal with the specified reason.
     *
     * @category runtime
     */
    public abort(reason?: unknown): void {
        this.#ac.abort(reason);
    }

    /**
     * Throws an exception after disposal or cancellation of the controller.
     *
     * @category runtime
     */
    public livenessAssertion(): void {
        assert(
            this.disposed === false,
            new AssertionException(
                `Task controller at level ${this.stack.level}, serial ${this.stack.serial} has been disposed`,
            ),
        );

        this.signal.throwIfAborted();
    }

    #track(reason: unknown): void {
        if (isWeakKey(reason) && !origins.has(reason)) {
            origins.set(reason, this.#frame);
        }
    }
}
