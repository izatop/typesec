import {afterEach, describe, expect, it} from "bun:test";

import {TestLoader} from "./test/index.mts";

describe("Hostess preload", () => {
    afterEach(() => TestLoader.clear());

    it("exports the global Hostess at generation zero on first load", async () => {
        const {default: v1} = await TestLoader.imports(import("./hostess.mjs"));
        expect(v1).toBe(globalThis.Hostess);

        const store = v1.use();
        expect(store.serial).toBe(0);
        expect(globalThis.Hostess.use().serial).toBe(0);
    });

    it("advances the global Hostess to generation one on reload", async () => {
        const {default: v2} = await TestLoader.imports(import("./hostess.mjs"));
        expect(v2).toBe(globalThis.Hostess);

        const store = v2.use();
        expect(store.serial).toBe(1);
        expect(globalThis.Hostess.use().serial).toBe(1);
    });
});
