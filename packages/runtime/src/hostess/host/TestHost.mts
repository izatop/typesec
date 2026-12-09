import {HostAbstract} from "../HostAbstract.mts";

/**
 * Keeps the runtime available to tests and skips process signal handlers.
 *
 * @category runtime
 */
export class TestHost extends HostAbstract {
    /**
     * Leaves the shared runtime open after a test task finishes.
     *
     * @category runtime
     */
    public override async release(): Promise<void> {}

    protected override watch(): void {}
    protected override terminate(): void {}
}
