import {setImmediate} from "node:timers/promises";

import type {Fn} from "@typesec/the";

import {ProductionHost} from "./ProductionHost.mts";

/**
 * Defers production shutdown actions until the next event loop turn so a new generation can cancel them.
 *
 * @category runtime
 */
export class DevelopmentHost extends ProductionHost {
    protected override terminate(code: number): void {
        this.#cancellable(() => super.terminate(code));
    }

    /**
     * Schedules runtime disposal for the next event loop turn unless a new generation cancels it.
     *
     * @category runtime
     */
    public override async release(): Promise<void> {
        return this.#cancellable(() => super.release());
    }

    #cancellable(fn: Fn<[], void>): void {
        const hostess = Hostess.use();
        const ac = new AbortController();
        const dispose = hostess.listen("next", () => ac.abort());

        setImmediate(null, ac).then(fn).finally(dispose);
    }
}
