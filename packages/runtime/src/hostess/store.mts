import {Hostess} from "./Hostess.mts";

if (globalThis.Hostess) {
    globalThis.Hostess.increment();
}

export default (globalThis.Hostess ??= Hostess);
