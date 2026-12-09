import {scheduler} from "node:timers/promises";

import {assert, AssertionException, type Fn, type Promisify, type Task, type TaskResult} from "@typesec/the";

import {als} from "../als.mts";

export type TaskStack = {level: number; serial: number};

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

    public get size(): number {
        return this.#children.size;
    }

    public get stack(): TaskStack {
        return this.#stack;
    }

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

    public async run<A extends unknown[], R extends TaskResult, T extends Task<A, R>>(fn: T, ...args: A): Promise<R> {
        this.livenessAssertion();

        await using ads = new AsyncDisposableStack();
        const child = ads.use(this.spawn());

        return ads.use(await this.with(() => fn(...args), child));
    }

    public with<R>(fn: Fn<[], Promisify<R>>, context?: TaskController): Promisify<R> {
        return als.run(context ?? this, fn);
    }

    public wait(delay: number): Promise<void> {
        return scheduler.wait(delay, {signal: this.signal});
    }

    public abort(reason?: unknown): void {
        this.#ac.abort(reason);
    }

    public livenessAssertion(): void {
        assert(
            this.disposed === false,
            new AssertionException(
                `Liveness assertion error at TaskController { level: ${this.stack.level}, serial: ${this.stack.serial} }`,
            ),
        );

        this.signal.throwIfAborted();
    }
}
