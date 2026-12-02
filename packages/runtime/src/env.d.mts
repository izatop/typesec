import type {Hostess} from "./hostess/Hostess.mts";

declare module "bun" {
    interface Env {
        TRACE?: "Y";
        VERBOSE?: "v" | "vv" | "vvv" | "vvvv";
    }
}

declare global {
    interface HostessConstructor {
        getStore(): Hostess;
        increment(): void;
        finalize(code: number): Promise<void>;
    }

    var Hostess: HostessConstructor;
}
