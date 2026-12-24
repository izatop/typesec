import {describe, expect, mock, test} from "bun:test";

import z from "zod";

import {contract, subscription} from "./index.mjs";
import {procedure} from "./procedure.mjs";
import {AsyncGeneratorContract, StringCountContract} from "./test/contracts.mjs";

describe("Procedure", () => {
    test("encodes the string length returned by a synchronous handler", async () => {
        const charsCount = procedure(StringCountContract, ({input}) => input.length);

        const input = "Hello, World!";
        const count = charsCount.encode(undefined, input);

        expect(count).toBe(input.length);
    });

    test("skips direct and factory handlers when context middleware rejects", async () => {
        const failure = new Error("Failed");
        const middleware = mock(async (_context: string) => {
            throw failure;
        });
        const prepared = procedure.use<string>().use<string>(middleware);
        const handler = mock(async () => 0);
        const direct = prepared(StringCountContract, handler);
        const built = prepared(StringCountContract).create(handler);

        await expect(direct.run("first", "abc")).rejects.toBe(failure);
        await expect(built.encode("second", "abc")).rejects.toBe(failure);
        expect(middleware).toHaveBeenCalledWith("first");
        expect(middleware).toHaveBeenCalledWith("second");
        expect(handler).not.toHaveBeenCalled();
    });

    test("passes the context through each middleware in the order of the calls", async () => {
        const parse = async (context: string) => Number(context);
        const double = (context: number) => context * 2;
        const handler = async ({context}: {context: number}) => context;
        const chained = procedure.use<string>().use(parse).use(double);

        const direct = chained(StringCountContract, handler);
        const built = chained(StringCountContract)
            .use((context) => context + 1)
            .create(handler);

        expect(await direct.encode("2" as never, "abc")).toBe(4);
        expect(await built.encode("2" as never, "abc")).toBe(5);
    });

    test("does not run the next middleware or the handler after a failed middleware", async () => {
        const failure = new Error("Failed");
        const next = mock((context: string) => context);
        const handler = mock(async () => 0);
        const failing = async (_context: string): Promise<string> => {
            throw failure;
        };

        const direct = procedure.use<string>().use(failing).use(next)(StringCountContract, handler);
        const built = procedure.use<string>()(StringCountContract).use(failing).use(next).create(handler);

        await expect(direct.encode("first", "abc")).rejects.toBe(failure);
        await expect(built.encode("first", "abc")).rejects.toBe(failure);
        expect(next).not.toHaveBeenCalled();
        expect(handler).not.toHaveBeenCalled();
    });

    test("keeps the middleware if the next call sets only the context type", async () => {
        const upper = procedure.use<string>().use((context) => context.toUpperCase());
        const typed = upper.use<string>()(contract({output: z.string()}), async ({context}) => context);

        expect(await typed.encode("a", null)).toBe("A");
    });

    test("encodes the result of a handler that returns a promise without async", async () => {
        const text = z.codec(z.string(), z.number(), {decode: Number, encode: String});
        const count = procedure(contract({input: z.string(), output: text}), ({input}) =>
            Promise.resolve(input.length),
        );

        expect(await count.encode(undefined, "abc")).toBe("3");
        expect(await count.run(undefined, "abc")).toBe(3);
    });

    test("limits local and encoded streams and rejects invalid input during encoding", async () => {
        const stream = procedure(AsyncGeneratorContract, async function* ({input}) {
            yield* input.chars.slice(0, input.max);
        });
        const input = {chars: ["a", "b"], max: 1};

        expect(await Array.fromAsync(stream.run(undefined, input))).toEqual(["a"]);
        expect(() => stream.encode(undefined, {chars: ["ab"], max: 1})).toThrow(z.ZodError);
        expect(await Array.fromAsync(stream.encode(undefined, input))).toEqual(["a"]);
    });

    test("runs middleware on first read and round-trips each item through the codec", async () => {
        const number = z.codec(z.string(), z.number(), {decode: Number, encode: String});
        const values = contract({input: number, output: subscription(number)});
        const offset = mock(async (value: number) => value + 1);
        const stream = procedure
            .use<number>()(values)
            .use(offset)
            .create(async function* ({context, input}) {
                yield input + context;
                yield input + context + 1;
            });

        const encoded = stream.encode(2, "4");

        expect(offset).not.toHaveBeenCalled();
        expect(await Array.fromAsync(encoded)).toEqual(["7", "8"]);
        expect(offset).toHaveBeenCalledTimes(1);

        const decoded = values.config.output.parse(stream.encode(2, "4"));

        expect(await Array.fromAsync(decoded)).toEqual([7, 8]);
    });
});
