import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "../test.mts";
import {ReadonlyRef} from "./ReadonlyRef.mts";

describe("ReadonlyRef", () => {
    it("assign returns a ref with the assigned value type", () => {
        const ref = new ReadonlyRef<number>();

        expect(ref.has()).toBeFalse();
        expect(isXEqualToY<typeof ref.value, number | undefined>(true)).toBeTruthy();

        const value = Math.random();
        const settled = ref.assign(value);

        expect(isXEqualToY<typeof ref.value, number>(false)).toBeFalse();
        expect(isXEqualToY<typeof settled.value, number>(true)).toBeTruthy();
    });

    it("use stores and returns the supplied value", () => {
        using ref = new ReadonlyRef<number>();

        expect(ref.use(42)).toBe(42);
        expect(ref.has()).toBeTrue();
        expect(ref).toHaveProperty("value", 42);
    });

    it("leaving the using scope disposes the ref and clears its value", () => {
        const ref = new ReadonlyRef<number>();
        {
            using _ = ref;

            ref.assign(1);

            expect(ref.disposed).toBeFalse();
        }

        expect(ref.disposed).toBeTrue();
        expect(ref.value).toBeUndefined();
    });
});
