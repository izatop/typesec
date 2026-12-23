import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {context} from "./context.mjs";
import {schema} from "./schema.mjs";

describe("context", () => {
    type Store = {readonly prefix: string};

    const store: Store = {prefix: "p-"};

    it("hands the context to every step as a typed second argument", () => {
        const withStore = context(store);
        const label = withStore(schema(z.string())).pipe((value, ctx) => {
            expect(isXEqualToY<typeof ctx, Store>(true)).toBe(true);

            return ctx.prefix + value;
        });

        expect(label.run("1")).toBe("p-1");
    });

    it("takes a typed input with no step in front of it, the way pipeline<T>() does", () => {
        type Command = {id: string; amount: number};
        const flow = context({rate: 2})<Command>().pipe((command, ctx) => command.amount * ctx.rate);

        expect(isXEqualToY<Parameters<typeof flow.run>[0], Command>(true)).toBe(true);
        expect(isXEqualToY<ReturnType<typeof flow.run>, number>(true)).toBe(true);
        expect(flow.run({id: "1", amount: 3})).toBe(6);
        expect("parse" in flow).toBe(false);
    });

    it("lets a failing context factory out unchanged, before any stage runs", async () => {
        const boom = new Error("no snapshot");
        const ran: string[] = [];
        const failing = context(() => {
            throw boom;
        });
        const flow = failing(schema(z.number())).pipe((value) => {
            ran.push("stage");

            return value;
        });

        expect(() => flow.parse(1)).toThrow(boom);
        expect(ran).toEqual([]);

        const failingAsync = context(async () => {
            throw boom;
        })(schema(z.number())).pipe((value) => value);

        await expect(failingAsync.parse(1)).rejects.toThrow(boom);
    });

    it("builds the same pipeline whether it is called or piped", () => {
        const withStore = context(store);
        const called = withStore(schema(z.string())).pipe((value, ctx) => ctx.prefix + value);
        const piped = withStore.pipe(schema(z.string())).pipe((value, ctx) => ctx.prefix + value);

        expect("parse" in called).toBe(true);
        expect("parse" in piped).toBe(true);
        expect(called.parse("1")).toBe(piped.parse("1"));
    });

    it("fixes a value at declaration and calls a factory on every run and parse", () => {
        let seed = 1;
        const fixed = context(seed)().pipe((_value: unknown, ctx) => ctx);
        const lazy = context(() => seed)().pipe((_value: unknown, ctx) => ctx);

        seed = 2;

        expect(fixed.run(undefined)).toBe(1);
        expect(lazy.run(undefined)).toBe(2);

        seed = 3;

        expect(lazy.run(undefined)).toBe(3);
    });

    it("resolves the factory once per run, not once per stage", () => {
        let calls = 0;
        const flow = context(() => ++calls)(schema(z.string()))
            .pipe((value, ctx) => [value, ctx])
            .pipe((seen, ctx) => [...seen, ctx])
            .pipe((seen, ctx) => [...seen, ctx]);

        expect(flow.parse("v")).toEqual(["v", 1, 1, 1]);
        expect(calls).toBe(1);

        expect(flow.parse("v")).toEqual(["v", 2, 2, 2]);
        expect(calls).toBe(2);
    });

    it("keeps a synchronous context synchronous", () => {
        const flow = context({factor: 3})(schema(z.number())).pipe((value, ctx) => value * ctx.factor);

        expect(isXEqualToY<ReturnType<typeof flow.run>, number>(true)).toBe(true);
        expect(flow.parse(2)).toBe(6);
    });

    it("promises everything after an asynchronous context and still resolves it before the steps", async () => {
        const flow = context(async () => ({factor: 3}))(schema(z.number())).pipe((value, ctx) => {
            expect(isXEqualToY<typeof ctx, {factor: number}>(true)).toBe(true);

            return value * ctx.factor;
        });

        expect(isXEqualToY<ReturnType<typeof flow.parse>, Promise<number>>(true)).toBe(true);
        await expect(flow.parse(2)).resolves.toBe(6);
    });

    it("exposes parse only when a schema starts the pipeline", () => {
        const withStore = context(store);

        expect("parse" in withStore(schema(z.string()))).toBe(true);
        expect("parse" in withStore()).toBe(false);
        expect("parse" in withStore((value: string) => value.trim())).toBe(false);
        expect(() => withStore(schema(z.string())).parse(1)).toThrow();
    });
});
