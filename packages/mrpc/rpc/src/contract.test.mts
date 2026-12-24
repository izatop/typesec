import {describe, expect, test} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {contract} from "./contract.mjs";

describe("Contract", () => {
    test("exposes the supplied input and output schemas in config", async () => {
        const input = z.string();
        const output = z.number();
        const charsCount = contract({input, output});

        expect(charsCount.config).toEqual({input, output});
    });

    test("accepts only null without an input schema", () => {
        const {input} = contract({output: z.number()}).config;

        expect(isXEqualToY<z.output<typeof input>, null>(true)).toBeTrue();
        expect(input.safeParse(null).success).toBeTrue();
        expect(input.safeParse({}).success).toBeFalse();
    });

    test("returns no value without an output schema", () => {
        const {output} = contract({input: z.string()}).config;

        expect(isXEqualToY<z.output<typeof output>, void>(true)).toBeTrue();
        expect(output.safeParse(undefined).success).toBeTrue();
        expect(output.safeParse("a").success).toBeFalse();
    });

    test("keeps the type of a schema that a generic function receives", () => {
        const page = <T extends z.ZodType>(item: T) =>
            contract({input: item, output: z.object({items: z.array(item)})});
        const {input, output} = page(z.date()).config;

        expect(isXEqualToY<z.output<typeof input>, Date>(true)).toBeTrue();
        expect(isXEqualToY<z.output<typeof output>, {items: Date[]}>(true)).toBeTrue();
        expect(output.safeParse({items: [new Date(0)]}).success).toBeTrue();
        expect(output.safeParse({items: ["a"]}).success).toBeFalse();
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
