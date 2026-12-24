import {describe, expect, test} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {contract, domain, procedure} from "./index.mjs";
import {MyBackend} from "./test/backend.mjs";
import {backend} from "./test/context.mjs";
import {TestDomain} from "./test/domain.mjs";

describe("Backend", () => {
    test("creates static resolvers that preserve sync and async return types", async () => {
        const MyResolvers = MyBackend.createStatic(Math);

        const input = "Hello, World!";
        const result = MyResolvers.strings.count(input);

        expect(result).toBe(input.length);

        type CountReturnType = ReturnType<typeof MyResolvers.strings.count>;
        expect(isXEqualToY<CountReturnType, number>(true));

        const result2 = await MyResolvers.strings.async(null);

        expect(result2).toBeNumber();

        type CountReturnType2 = ReturnType<typeof MyResolvers.strings.async>;
        expect(isXEqualToY<CountReturnType2, Promise<number>>(true));
    });

    test("returns the character count at the requested nested path", async () => {
        const input = "Hello, World!";
        const res = await MyBackend.execute(Math, {
            strings: {
                count: [input],
            },
        });

        expect(res).toEqual({strings: {count: input.length}});
    });

    test("creates nested resolvers from an async context provider", async () => {
        const resolvers = await MyBackend.createStatic(async () => Math);

        expect(MyBackend.domain).toBe(TestDomain);
        expect(resolvers.strings.count("abc")).toBe(MyBackend.implementation.strings.count.run(Math, "abc"));
    });

    test("encodes rounded numbers as strings and keeps local results numeric", async () => {
        const number = z.codec(z.string(), z.number(), {decode: Number, encode: String});
        const round = contract({input: number, output: number});
        const clear = contract({input: z.string(), output: z.void()});
        const removed: string[] = [];
        const api = backend(domain("NumericQueries", {round, cache: {clear}}), {
            round: procedure.use<Math>()(round, async ({context, input}) => context.round(input)),
            cache: {
                clear: procedure(clear, ({input}) => {
                    removed.push(input);
                }),
            },
        });

        const encoded = await api.execute(Math, {round: ["1.6"], cache: {clear: ["a"]}});

        expect(encoded).toEqual({round: "2", cache: {clear: null}});
        expect(removed).toEqual(["a"]);

        const local = await api.query(Math, {round: [2.6], cache: {clear: ["b"]}});

        expect(local.round).toBe(3);
        expect(removed).toEqual(["a", "b"]);
    });

    test("rejects malformed nodes, unknown paths and invalid arguments", async () => {
        await expect(MyBackend.execute(Math, {strings: null})).rejects.toThrow("Wrong query");
        await expect(MyBackend.execute(Math, {strings: {missing: []}})).rejects.toThrow("Unknown path missing");
        await expect(MyBackend.execute(Math, {strings: {count: [42]}})).rejects.toThrow(z.ZodError);
    });
});
