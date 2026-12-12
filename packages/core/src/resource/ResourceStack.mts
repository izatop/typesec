import {assert, AssertionException} from "@typesec/the/assert";
import {identify} from "@typesec/the/object";
import type {Tracer} from "@typesec/tracer";

import {DisposalEntry} from "./DisposalEntry.mjs";

/** The stack identifier for each resource. Only one stack can own a resource. */
const holders = new WeakMap<Disposable | AsyncDisposable, string>();

/**
 * Releases resources in reverse order.
 * Cleanup waits for pending work.
 *
 * @category resource
 * @internal
 */
export class ResourceStack {
    readonly #id: string;
    readonly #trace: Tracer;
    readonly #resources: DisposalEntry[] = [];
    readonly #entries = new WeakMap<Disposable | AsyncDisposable, DisposalEntry>();
    readonly #pending = new Set<Promise<void>>();

    /** The stack name for traces and ownership errors. */
    constructor(id: string, trace: Tracer) {
        this.#id = id;
        this.#trace = trace;
    }

    /**
     * Adds the resource once and reports if it is new.
     * The stack refuses resources that another stack owns.
     *
     * @category resource
     */
    public push(resource: Disposable | AsyncDisposable): boolean {
        if (this.#entries.has(resource)) {
            return false;
        }

        const holder = holders.get(resource);
        assert(
            holder === undefined,
            () => new AssertionException(this.#trace.format("own(%s): owned by %s", identify(resource), holder)),
        );

        const entry = new DisposalEntry(resource);
        holders.set(resource, this.#id);
        this.#entries.set(resource, entry);
        this.#resources.push(entry);

        return true;
    }

    /**
     * Starts cleanup for one resource and removes it from the stack.
     * Stack cleanup still waits for this attempt.
     *
     * @category resource
     */
    public release(resource: Disposable | AsyncDisposable): Promise<void> {
        const entry = this.#entries.get(resource);
        assert(entry, () => new AssertionException(this.#trace.format("release(%s): not owned", identify(resource))));

        const attempt = entry.dispose();
        const index = this.#resources.indexOf(entry);
        if (index >= 0) {
            this.#resources.splice(index, 1);

            // Out of the stack, the attempt still counts as pending work; its failure stays with the caller.
            this.join(attempt);
        }

        return attempt;
    }

    /**
     * Returns a promise that resolves after cleanup.
     * This method does not start cleanup.
     * For an unknown resource, it returns `undefined`.
     *
     * @category resource
     */
    public settled(resource: Disposable | AsyncDisposable): Promise<void> | undefined {
        return this.#entries.get(resource)?.settled;
    }

    /**
     * Makes stack cleanup wait for the operation.
     * If you supply `onError`, it receives failures.
     * Otherwise, the caller handles failures.
     *
     * @category resource
     */
    public join(work: Promise<unknown>, onError?: (error: unknown) => void): void {
        const settle = () => void this.#pending.delete(pending);
        const pending = work.then(settle, (error) => {
            onError?.(error);
            settle();
        });

        this.#pending.add(pending);
    }

    /**
     * The total number of pending operations and resources in the stack.
     * Cleanup is complete when the count is zero.
     *
     * @category resource
     */
    public get size(): number {
        return this.#pending.size + this.#resources.length;
    }

    /**
     * Returns the next operation for stack cleanup.
     * Pending work has priority over the most recent resource.
     *
     * @category resource
     */
    public next(): Promise<unknown> {
        return this.#pending.size ? Promise.all(this.#pending) : this.#resources.pop()!.dispose();
    }
}
