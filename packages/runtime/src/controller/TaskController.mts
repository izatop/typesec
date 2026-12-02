import {scheduler} from "node:timers/promises";

import {type Fn, type Promisify, type Task, task, type TaskResult} from "@typesec/the";
import {ReadonlyRef} from "@typesec/the/classes";

import {als} from "../als.mts";

export type TaskStack = [level: number, serial: number];

export class TaskController extends AsyncDisposableStack {
    readonly #ac = new AbortController();
    readonly #children = new Set<TaskController>();
    readonly #parent = new ReadonlyRef<TaskController>();
    readonly #stack: TaskStack;

    protected constructor(parent?: TaskController) {
        super();

        this.#stack = this.#getStack(parent);
    }

    public get stack(): TaskStack {
        return this.#stack;
    }

    public get signal(): AbortSignal {
        return this.#ac.signal;
    }

    #getStack(parent?: TaskController): TaskStack {
        if (parent) {
            const [level, serial] = parent.stack;

            this.#parent.assign(parent);

            return [level + 1, serial];
        }

        return [0, 0];
    }

    public spawn(): TaskController {
        const child = new TaskController(this);
        this.#children.add(child);

        child.defer(() => {
            this.#children.delete(child);
        });

        return child;
    }

    public async run<A extends unknown[], R extends TaskResult, T extends Task<A, R>>(fn: T, ...args: A): Promise<R> {
        return this.with(async () => {
            await using stack = new AsyncDisposableStack();
            const child = stack.use(this.spawn());

            return await als.run(child, async () => stack.use(await task.run(fn, args)));
        });
    }

    public with<R>(fn: Fn<[], Promisify<R>>): Promisify<R> {
        return als.run(this, fn);
    }

    public wait(delay: number): Promise<void> {
        return scheduler.wait(delay, {signal: this.signal});
    }

    public abort(reason?: unknown): void {
        this.#ac.abort(reason);
    }
}
