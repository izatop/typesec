import {ExitSignals} from "../../const.mts";
import {logger} from "../../logger.mts";
import {HostAbstract} from "../HostAbstract.mts";

/**
 * Handles process shutdown signals and disposes the shared runtime in production.
 *
 * @category runtime
 */
export class ProductionHost extends HostAbstract {
    /**
     * Installs process signal handlers that cancel the runtime.
     * Runtime cleanup removes the handlers.
     *
     * @category runtime
     */
    public override watch(): void {
        const onSignalReceived = (signal: NodeJS.Signals) => {
            logger.info("Signal received %s", signal);
            if (!this.runtime.signal.aborted) {
                this.runtime.abort(`Runtime shutdown requested by ${signal}`);
            }
        };

        for (const signal of ExitSignals) {
            process.on(signal, onSignalReceived);
            this.runtime.defer(() => void process.removeListener(signal, onSignalReceived));
        }
    }

    /**
     * Disposes the shared runtime and waits for its registered cleanup callbacks.
     *
     * @category runtime
     */
    public override async release(): Promise<void> {
        return this.runtime.disposeAsync();
    }

    protected override terminate(code: number): void {
        process.exit(code);
    }
}
