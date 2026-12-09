import type {Hostess} from "./hostess/Hostess.mts";

declare global {
    interface HostessConstructor {
        use(): Hostess;
        increment(): void;
    }

    var Hostess: HostessConstructor;
}
