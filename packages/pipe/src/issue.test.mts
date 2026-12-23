import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {issue} from "./issue.mjs";
import {pipeline} from "./pipeline.mjs";
import {refine} from "./refine.mjs";
import {schema} from "./schema.mjs";

describe("issue", () => {
    it("wraps a synchronous error with a message and cause", () => {
        const reason = new Error("database offline");
        const load = issue(() => {
            throw reason;
        }, "Cannot load payment");

        try {
            load("payment-1");
            throw new Error("Expected issue to throw");
        } catch (error) {
            expect(error).toBeInstanceOf(Error);
            expect((error as Error).message).toBe("Cannot load payment");
            expect((error as Error).cause).toBe(reason);
        }
    });

    it("maps an asynchronous rejection with its step payload", async () => {
        const reason = new Error("timeout");
        const payload = {paymentId: "payment-1"};
        const load = issue(
            async (_input: typeof payload) => {
                throw reason;
            },
            (caught, input) => new Error(`Cannot load ${input.paymentId}`, {cause: caught}),
        );

        await expect(load(payload)).rejects.toEqual(new Error("Cannot load payment-1", {cause: reason}));
    });

    it("returns a successful result unchanged", async () => {
        const sync = issue((value: string) => value.length, "unused");
        const asyncStep = issue(async (value: string) => value.length, "unused");

        expect(sync("value")).toBe(5);
        await expect(asyncStep("value")).resolves.toBe(5);
    });

    it("normalizes custom thenables to a native Promise type", async () => {
        class CustomPromise<T> extends Promise<T> {
            public readonly custom = true;
        }

        const wrapped = issue(() => new CustomPromise<number>((resolve) => resolve(5)), "unused");
        const result = wrapped(undefined);

        expect(isXEqualToY<typeof result, Promise<number>>(true)).toBe(true);
        expect(result).toBeInstanceOf(Promise);
        expect(result).not.toBeInstanceOf(CustomPromise);
        await expect(result).resolves.toBe(5);
    });

    it("preserves schema and pattern step capabilities", () => {
        const parser = issue(schema(z.string()), (reason, payload) => {
            expect(isXEqualToY<typeof payload, unknown>(true)).toBe(true);
            return new Error(`Invalid string: ${String(payload)}`, {cause: reason});
        });
        const parsed = pipeline(parser).pipe((value) => value.length);
        const narrowed = pipeline<{kind: "a" | "b"}>().pipe(issue(refine({kind: "a"}), "Expected A"));

        expect("parse" in parsed).toBe(true);
        expect(parsed.parse("value")).toBe(5);
        expect(() => parsed.parse(1)).toThrow("Invalid string: 1");
        expect(isXEqualToY<ReturnType<typeof narrowed.run>, {kind: "a" | "b"} & {kind: "a"}>(true)).toBe(true);
        expect(narrowed.run({kind: "a"})).toEqual({kind: "a"});
    });

    it("does not catch errors from later pipeline steps", () => {
        const later = new Error("later");
        const operation = pipeline(issue((value: string) => value, "wrapped")).pipe(() => {
            throw later;
        });

        expect(() => operation.run("value")).toThrow(later);
    });
});
