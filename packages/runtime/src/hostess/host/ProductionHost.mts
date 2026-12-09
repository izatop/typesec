import {ExitSignals} from "../../const.mts";
import {runtime} from "../../runtime.mts";
import {HostAbstract} from "../HostAbstract.mts";

export class ProductionHost extends HostAbstract {
    protected override terminate(code: number): void {
        if (code > 0) {
            runtime.abort(code);
        }

        runtime.defer(() => process.exit(code));
    }

    protected override watch(): void {
        for (const signal of ExitSignals) {
            process.on(signal, this.#onSignalReceived);
        }
    }

    public override async release(): Promise<void> {
        await runtime.disposeAsync();
    }

    #onSignalReceived = (signal: NodeJS.Signals) => {
        runtime.abort(`Normal ${signal} received`);
    };
}
