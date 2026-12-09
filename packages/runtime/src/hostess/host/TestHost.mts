import {HostAbstract} from "../HostAbstract.mts";

export class TestHost extends HostAbstract {
    public override async release(): Promise<void> {}

    protected override watch(): void {}
    protected override terminate(): void {}
}
