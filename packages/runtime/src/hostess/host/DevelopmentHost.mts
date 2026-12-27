import {ProductionHost} from "./ProductionHost.mts";

/**
 * Ends the process after a shutdown signal, although `bun --hot` keeps it alive.
 * When a hot reload replaces the generation, its host releases the runtime and does not end the process.
 *
 * @category runtime
 */
export class DevelopmentHost extends ProductionHost {
    /**
     * Releases the runtime and, after a shutdown signal, ends the process with code 0.
     * A nonzero code or a failed release ends the process with an error code first.
     *
     * @category runtime
     */
    public override async close(code: number, reason?: unknown): Promise<void> {
        await super.close(code, reason);
        if (this.signalReceived.has()) {
            setImmediate(() => process.exit(0));
        }
    }
}
