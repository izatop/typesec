import {ExitSignals} from "../../const.mts";
import {runtime} from "../../runtime.mts";
import {HostAbstract} from "../HostAbstract.mts";

/**
 * Handles process shutdown signals and disposes the shared runtime in production.
 *
 * @category runtime
 */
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

    /**
     * Disposes the shared runtime and waits for its registered cleanup callbacks.
     *
     * @category runtime
     */
    public override async release(): Promise<void> {
        await runtime.disposeAsync();
    }

    #onSignalReceived = (signal: NodeJS.Signals) => {
        runtime.abort(`Runtime shutdown requested by ${signal}`);
    };
}
