import {setImmediate} from "node:timers/promises";

import type {Fn} from "@typesec/the";

import {ProductionHost} from "./ProductionHost.mts";

export class DevelopmentHost extends ProductionHost {
    protected override terminate(code: number): void {
        this.#cancellable(() => super.terminate(code));
    }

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
