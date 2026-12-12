import {expect, spyOn, test} from "bun:test";

import {Hostess} from "./hostess/Hostess.mjs";
import {TestLoader} from "./test/TestLoader.mts";

test("preload installs Hostess once and increments the existing manager on reload", async () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "Hostess");
    Reflect.deleteProperty(globalThis, "Hostess");

    using increment = spyOn(Hostess, "increment").mockImplementation(() => {});

    try {
        const load = () => TestLoader.imports(import(`./hostess.mts?preload-test=${crypto.randomUUID()}`));

        const first = await load();

        expect(first.default).toBe(Hostess);
        expect(globalThis.Hostess).toBe(Hostess);
        expect(increment).not.toHaveBeenCalled();

        const second = await load();

        expect(second.default).toBe(first.default);
        expect(increment).toHaveBeenCalledTimes(1);
    } finally {
        TestLoader.clear();
        if (previous) Object.defineProperty(globalThis, "Hostess", previous);
        else Reflect.deleteProperty(globalThis, "Hostess");
    }
});
