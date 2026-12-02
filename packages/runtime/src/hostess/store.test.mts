import {afterEach, describe, expect, it} from "bun:test";

import {TestLoader} from "./test/index.mts";

describe("store test", () => {
    afterEach(() => TestLoader.clear());

    it("should initialize store", async () => {
        const {default: v1} = await TestLoader.imports(import("./store.mjs"));
        expect(v1).toBe(globalThis.Hostess);

        const store = v1.getStore();
        expect(store.serial).toBe(0);
        expect(globalThis.Hostess.getStore().serial).toBe(0);
    });

    it("should increase generation", async () => {
        const {default: v2} = await TestLoader.imports(import("./store.mjs"));
        expect(v2).toBe(globalThis.Hostess);

        const store = v2.getStore();
        expect(store.serial).toBe(1);
        expect(globalThis.Hostess.getStore().serial).toBe(1);
    });
});
