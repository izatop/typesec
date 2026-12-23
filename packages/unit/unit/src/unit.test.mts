import {describe, expect, it} from "bun:test";

import {TestUnit} from "./test/TestUnit.mts";
import {unit} from "./unit.mts";

describe("unit", () => {
    it("construct", () => {
        const payload = Math.random();
        const u1 = unit(TestUnit, {payload});

        expect(u1).toBeInstanceOf(TestUnit);
        expect(u1.description).toEqual({payload});
    });
});
