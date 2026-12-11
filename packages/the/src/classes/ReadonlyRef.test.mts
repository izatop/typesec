import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "../test.mts";
import {ReadonlyRef} from "./ReadonlyRef.mts";

describe("SingletoneRef", () => {
    it("should works", () => {
        const ref = new ReadonlyRef<number>();

        expect(ref.has()).toBeFalse();
        expect(isXEqualToY<typeof ref.value, undefined>(true)).toBeTruthy();

        const value = Math.random();
        const settled = ref.assign(value);

        expect(isXEqualToY<typeof ref.value, number>(false)).toBeFalse();
        expect(isXEqualToY<typeof settled.value, number>(true)).toBeTruthy();
    });

    it("should dispose", () => {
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
