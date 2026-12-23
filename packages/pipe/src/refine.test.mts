import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";

import {RefinementError} from "./errors.mjs";
import {pipeline} from "./pipeline.mjs";
import {refine} from "./refine.mjs";

describe("refine", () => {
    type Operation = {
        kind: "avg" | "min" | "max";
        source: "user" | "schedule";
        values: number[];
    };

    it("narrows a value with a shallow multi-key pattern", () => {
        const operation: Operation = {kind: "avg", source: "schedule", values: [2, 4]};
        const scheduledAverage = pipeline<Operation>().pipe(refine({kind: "avg", source: "schedule"}));
        const result = scheduledAverage.run(operation);

        expect(
            isXEqualToY<ReturnType<typeof scheduledAverage.run>, Operation & {kind: "avg"; source: "schedule"}>(true),
        ).toBe(true);
        expect(result).toBe(operation as typeof result);
    });

    it("uses Object.is for pattern values", () => {
        const value = {amount: Number.NaN};

        expect(
            pipeline<typeof value>()
                .pipe(refine({amount: Number.NaN}))
                .run(value),
        ).toBe(value);
    });

    it("throws RefinementError when a pattern does not match", () => {
        const scheduled = pipeline<Operation>().pipe(refine({source: "schedule"}));

        expect(() => scheduled.run({kind: "avg", source: "user", values: []})).toThrow(RefinementError);
    });

    it("narrows with a type predicate", () => {
        type NonEmptyOperation = Operation & {values: [number, ...number[]]};
        const nonEmpty = pipeline<Operation>().pipe(
            refine((operation): operation is NonEmptyOperation => operation.values.length > 0),
        );

        expect(isXEqualToY<ReturnType<typeof nonEmpty.run>, NonEmptyOperation>(true)).toBe(true);
        expect(nonEmpty.run({kind: "min", source: "user", values: [1]}).values[0]).toBe(1);
        expect(() => nonEmpty.run({kind: "min", source: "user", values: []})).toThrow(RefinementError);
    });

    it("rejects an empty pattern", () => {
        expect(() => refine({})).toThrow(RefinementError);
    });
});
