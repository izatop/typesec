import {HostAbstract} from "../HostAbstract.mts";

export class ProductionHost extends HostAbstract {
    public override watch(): void {}
    public override async finalize(): Promise<void> {}
}
