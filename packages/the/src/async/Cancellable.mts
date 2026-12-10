import {setImmediate} from "node:timers/promises";

import {Dispatcher} from "../dispatcher.mts";
import type {Fn} from "../type.mts";

export type ImmediateFunction = Fn<[], void>;
export type CancellableEventList = {
    abort: [];
    error: [reason: unknown];
};

export class Cancellable extends Dispatcher<CancellableEventList> {
    readonly #queue: AbortController[] = [];

    public setImmediate(fn: ImmediateFunction): Cancellable {
        const ac = new AbortController();
        this.#queue.push(ac);
        setImmediate(null, ac)
            .then(
                () => {
                    this.#queue.splice(0);
                    fn();
                },
                () => void 0,
            )
            .catch((reason) => this.fire("error", reason));

        return this;
    }

    public abort(reason?: unknown): void {
        this.#queue.splice(0).forEach((ac) => ac.abort(reason));
        this.fire("abort");
    }
}
