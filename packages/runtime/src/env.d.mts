import type {Hostess} from "./hostess/Hostess.mts";

declare global {
    interface HostessConstructor {
        use(): Hostess;
        increment(): Promise<void>;
    }

    var Hostess: HostessConstructor;
}
