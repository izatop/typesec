import {HostAbstract} from "../HostAbstract.mts";

export class TestHost extends HostAbstract {
    public override watch(): void {}
    public override async finalize(): Promise<void> {}
}
