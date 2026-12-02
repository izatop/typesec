import {HostAbstract} from "../HostAbstract.mts";

export class StageHost extends HostAbstract {
    public override watch(): void {}
    public override async finalize(): Promise<void> {}
}
