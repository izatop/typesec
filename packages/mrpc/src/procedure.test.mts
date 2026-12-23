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
        const denied = new Error("Denied");
        const guard = mock(async (_context: string) => {
            throw denied;
        });
        const guarded = procedure.use<string>().use<string>(guard);
        const handler = mock(async () => 0);
        const direct = guarded(StringCountContract, handler);
        const built = guarded(StringCountContract).create(handler);

        await expect(direct.run("guest", "abc")).rejects.toBe(denied);
        await expect(built.encode("visitor", "abc")).rejects.toBe(denied);
        expect(guard).toHaveBeenCalledWith("guest");
        expect(guard).toHaveBeenCalledWith("visitor");
        expect(handler).not.toHaveBeenCalled();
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
