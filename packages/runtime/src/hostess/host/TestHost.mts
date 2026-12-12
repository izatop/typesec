import {HostAbstract} from "../HostAbstract.mts";

/**
 * Keeps the runtime available to tests without process signal handlers.
 *
 * @category runtime
 */
export class TestHost extends HostAbstract {
    /**
     * Leaves the process signal handlers unchanged during tests.
     *
     * @category runtime
     */
    public override watch(): void {}
    /**
     * Leaves the runtime available for subsequent test operations.
     *
     * @category runtime
     */
    public override async release(): Promise<void> {}

    protected override terminate(): void {}
}
