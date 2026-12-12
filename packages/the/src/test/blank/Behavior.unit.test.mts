import {describe, expect, test} from "bun:test";

import {isBlank} from "../../blank.mjs";

describe("isBlank", async () => {
    test("treats the empty string as blank", () => {
        expect(isBlank("")).toBeTrue();
        expect(isBlank("hello")).toBeFalse();
    });

    test("treats empty arrays and arrays containing only undefined as blank", () => {
        expect(isBlank([])).toBeTrue();
        expect(isBlank(Array.from({length: 1}))).toBeTrue();
        expect(isBlank([1])).toBeFalse();
    });

    test("treats undefined as blank", () => {
        expect(isBlank(undefined)).toBeTrue();
    });

    test("should reject non-blank primitive values", () => {
        expect(isBlank(0)).toBeFalse();
        expect(isBlank(false)).toBeFalse();
        expect(isBlank(1n)).toBeFalse();
    });

    test("treats null and empty objects as blank", () => {
        expect(isBlank({})).toBeTrue();
        expect(isBlank(null)).toBeTrue();
        expect(isBlank({v: 1})).toBeFalse();
    });
});
