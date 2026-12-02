import {HostAbstract} from "../HostAbstract.mts";

export class DevelopmentHost extends HostAbstract {
    public override watch(): void {}
    public override async finalize(): Promise<void> {}
}
