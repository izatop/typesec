import {describe, expect, test} from "bun:test";

import z from "zod";

import {contract} from "../../contract.mjs";

describe("Contract", () => {
    test("exposes the supplied input and output schemas in config", async () => {
        const input = z.string();
        const output = z.number();
        const charsCount = contract({input, output});

        expect(charsCount.config).toEqual({input, output});
    });

    test("replaces one schema at a time without changing the original", () => {
        const input = z.string();
        const output = z.number();
        const original = contract({input, output});
        const flag = z.boolean();
        const changed = original.input(flag);
        const reversed = changed.output(input);

        expect(original.config).toEqual({input, output});
        expect(changed.config).toEqual({input: flag, output});
        expect(reversed.config).toEqual({input: flag, output: input});
    });
});
