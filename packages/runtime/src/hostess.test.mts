import {afterEach, describe, expect, it} from "bun:test";

import {TestLoader} from "./test/index.mts";

describe("store test", () => {
    afterEach(() => TestLoader.clear());

    it("should initialize store", async () => {
        const {default: v1} = await TestLoader.imports(import("./hostess.mjs"));
        expect(v1).toBe(globalThis.Hostess);

        const store = v1.use();
        expect(store.serial).toBe(0);
        expect(globalThis.Hostess.use().serial).toBe(0);
    });

    it("should increase generation", async () => {
        const {default: v2} = await TestLoader.imports(import("./hostess.mjs"));
        expect(v2).toBe(globalThis.Hostess);

        const store = v2.use();
        expect(store.serial).toBe(1);
        expect(globalThis.Hostess.use().serial).toBe(1);
    });
});
