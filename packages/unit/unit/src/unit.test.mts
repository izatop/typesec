import {describe, expect, it} from "bun:test";

import {isXEqualToY, isXExtendsOfY} from "@typesec/the/test";

import {type TestMetadata, TestUnit} from "./test/TestUnit.mts";
import {unit} from "./unit.mts";
import {UnitAbstract, type UnitMeta} from "./UnitAbstract.mts";

describe("unit", () => {
    it("construct", () => {
        const payload = Math.random();
        const u1 = unit(TestUnit, {payload});

        expect(u1).toBeInstanceOf(TestUnit);
        expect(u1.meta).toEqual({payload});
    });

    it("takes the type of the meta from the class", () => {
        type Meta = {payload: number; label?: string};
        class OptionalUnit extends UnitAbstract<Meta> {}

        const labeled = unit(OptionalUnit, {payload: 1, label: "one"});

        expect(isXEqualToY<typeof labeled.meta, Meta & UnitMeta>(true)).toBe(true);
        expect(labeled.meta).toEqual({payload: 1, label: "one"});
        expect(unit(OptionalUnit, {payload: 1}).meta).toEqual({payload: 1});
    });

    it("rejects a meta that does not fit the class", () => {
        type Meta = Parameters<typeof unit<TestMetadata, TestUnit>>[1];

        expect(isXExtendsOfY<{payload: number}, Meta>(true)).toBe(true);
        expect(isXExtendsOfY<{payload: string}, Meta>(false)).toBe(false);
    });
});
