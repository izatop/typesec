import type {Rec} from "@typesec/the";

import {DevelopmentHost} from "../hostess/host/DevelopmentHost.mts";
import {ProductionHost} from "../hostess/host/ProductionHost.mts";
import {StageHost} from "../hostess/host/StageHost.mts";
import {TestHost} from "../hostess/host/TestHost.mts";
import type {HostAbstract} from "../hostess/HostAbstract.mts";
import type {Hostess} from "../hostess/Hostess.mts";

export class GenerationController {
    public readonly host: HostAbstract;

    constructor(hostess: Hostess) {
        const hosts: Rec = {
            production: ProductionHost,
            development: DevelopmentHost,
            stage: StageHost,
            test: TestHost,
        } as const;

        this.host = new hosts[hostess.env]();
    }
}
