import {scheduler} from "node:timers/promises";

import {assert, AssertionException, type Fn, type Promisify, type Task, type TaskResult} from "@typesec/the";

import {als} from "../als.mts";

/**
 * Identifies a task by its depth in the controller tree and its zero-based serial among siblings.
 *
 * @category runtime
 */
export type TaskStack = {level: number; serial: number};

/**
 * Tracks a task’s child controllers and owns its cancellation signal and disposable resources.
 *
 * @category runtime
 */
export class TaskController extends AsyncDisposableStack {
    readonly #ac = new AbortController();
    readonly #children = new Set<TaskController>();
    readonly #parent: TaskController;
    readonly #stack: TaskStack;
    #spawns = 0;

    protected constructor(parent?: TaskController) {
        super();

        this.#parent = parent ?? this;
        this.#stack = this.#getStack();
    }

    /**
     * Counts direct child controllers that have yet to be disposed.
     *
     * @category runtime
     */
    public get size(): number {
        return this.#children.size;
    }

    /**
     * Returns the nesting level and sibling serial assigned when this controller was created.
     *
     * @category runtime
     */
    public get stack(): TaskStack {
        return this.#stack;
    }

    /**
     * Exposes the abort signal used to cancel waits on this controller.
     *
     * @category runtime
     */
    public get signal(): AbortSignal {
        return this.#ac.signal;
    }

    #getStack(): TaskStack {
        if (this.#parent === this) {
            return {level: 0, serial: 0};
        }

        const {level} = this.#parent.stack;

        return {level: level + 1, serial: this.#parent.#spawns};
    }

    /**
     * Creates a child controller and tracks it until the child is disposed.
     *
     * @category runtime
     */
    public spawn(): TaskController {
        if (0 === this.#children.size) {
            this.#spawns = 0;
        }

        const child = new TaskController(this);
        this.#children.add(child);
        this.#spawns++;

        child.defer(() => {
            this.#children.delete(child);
        });

        return child;
    }

    /**
     * Runs a task in a fresh child context and disposes the child and any registered task result before returning.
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
     * Calls a function with the given controller as its async context, defaulting to this controller.
     *
     * @category runtime
     */
    public with<R>(fn: Fn<[], Promisify<R>>, context?: TaskController): Promisify<R> {
        return als.run(context ?? this, fn);
    }

    /**
     * Waits for the given number of milliseconds or rejects if this controller is aborted.
     *
     * @category runtime
     */
    public wait(delay: number): Promise<void> {
        return scheduler.wait(delay, {signal: this.signal});
    }

    /**
     * Aborts this controller’s signal with the supplied reason.
     *
     * @category runtime
     */
    public abort(reason?: unknown): void {
        this.#ac.abort(reason);
    }

    /**
     * Throws if this controller has been disposed or its signal has been aborted.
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
}
