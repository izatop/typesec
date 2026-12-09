import {Hostess} from "./hostess/Hostess.mjs";

if (globalThis.Hostess) {
    globalThis.Hostess.increment();
} else {
    globalThis.Hostess = Hostess;
}

export default globalThis.Hostess;
