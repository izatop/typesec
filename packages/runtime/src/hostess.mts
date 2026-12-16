import {Hostess} from "./hostess/Hostess.mjs";

if (globalThis.Hostess) {
    await globalThis.Hostess.increment();
} else {
    globalThis.Hostess = Hostess;
}

export default globalThis.Hostess;
