import {ProductionHost} from "./ProductionHost.mts";

/**
 * Uses the production signal handlers.
 * The generation number determines if this host releases the runtime.
 *
 * @category runtime
 */
export class DevelopmentHost extends ProductionHost {
    /**
     * Installs the same process signal handlers as the production host.
     *
     * @category runtime
     */
    public override async watch(): Promise<void> {
        super.watch();
    }

    /**
     * Releases the runtime only when the generation number is zero.
     *
     * @category runtime
     */
    public override async release(): Promise<void> {
        const hostess = Hostess.use();
        if (hostess.serial > 0) {
            return;
        }

        return super.release();
    }
}
