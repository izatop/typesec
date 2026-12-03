import type {Hostess} from "./hostess/Hostess.mts";

declare global {
    interface HostessConstructor {
        getStore(): Hostess;
        increment(): void;
        finalize(code: number): Promise<void>;
    }

    var Hostess: HostessConstructor;
}
