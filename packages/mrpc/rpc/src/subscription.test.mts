import {describe, expect, test} from "bun:test";

import z from "zod";

import {subscription} from "./subscription.mjs";

describe("iterator", () => {
    test("yields ten strings before reporting a validation error for a number", async () => {
        async function* ag() {
            let i = 0;
            while (i++ < 10) yield `n ${i}`;
            yield 1;
        }

        const sub = subscription(z.string());
        const s = sub.parse(ag());

        const values: (string | unknown)[] = [];

        try {
            for await (const e of s) {
                values.push(e);
            }
        } catch (cause) {
            values.push(cause);
        }

        expect(values).toMatchSnapshot();
    });

    test("transforms the cleanup item and preserves the final return value", async () => {
        async function* source() {
            try {
                yield "first";
            } finally {
                yield "cleanup";
            }
        }
        const iterator = source();
        const stream = subscription(z.string().toUpperCase()).parse(iterator);

        expect(await stream.next()).toEqual({done: false, value: "FIRST"});
        expect(await stream.return?.("end")).toEqual({done: false, value: "CLEANUP"});
        expect(await stream.next()).toEqual({done: true, value: "end"});
    });

    test("rejects an invalid item yielded by the generator after throw", async () => {
        async function* source() {
            try {
                yield "first";
            } catch (error) {
                yield error;
            }
        }
        const iterator = source();
        const stream = subscription(z.string()).parse(iterator);

        await stream.next();

        await expect(stream.throw?.(42)).rejects.toThrow(z.ZodError);
    });

    test("reads items without adding missing return or throw methods", async () => {
        async function* source() {
            yield "item";
        }
        const iterator = Object.assign(source(), {return: undefined, throw: undefined});

        const stream = subscription(z.string()).parse(iterator);

        expect(stream.return).toBeUndefined();
        expect(stream.throw).toBeUndefined();
        expect(await Array.fromAsync(stream)).toEqual(["item"]);
    });

    test("rejects synchronous iterators", () => {
        expect(subscription(z.string()).safeParse(["a"].values()).success).toBeFalse();
    });

    test("closes the source when an item fails validation", async () => {
        let closed = false;
        async function* source() {
            try {
                yield 1;
                yield "invalid";
            } finally {
                closed = true;
            }
        }
        const stream = subscription(z.number()).parse(source());

        expect((await stream.next()).value).toBe(1);
        expect(closed).toBeFalse();

        await expect(stream.next()).rejects.toThrow(z.ZodError);
        expect(closed).toBeTrue();
    });
});
