import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {pipeline} from "./pipeline.mjs";
import {schema} from "./schema.mjs";
import {transform} from "./transform.mjs";
import {trust} from "./trust.mjs";

describe("pipeline", () => {
    it("starts with an identity step", () => {
        const identity = pipeline<string>();

        expect(isXEqualToY<ReturnType<typeof identity.run>, string>(true)).toBe(true);
        expect(identity.run("value")).toBe("value");
    });

    it("declares the output type up front and returns the input unchanged", () => {
        type Input = {id: string; status: "open" | "closed"};
        type Output = Input & {status: "open"};

        const declared = pipeline<Input, Output>();
        const input: Input = {id: "1", status: "open"};
        const result = declared.run(input);

        expect(isXEqualToY<Parameters<typeof declared.run>, [value: Input]>(true)).toBe(true);
        expect(isXEqualToY<typeof result, Output>(true)).toBe(true);
        expect(result).toBe(input as Output);
        expect("parse" in declared).toBe(false);
    });

    it("gives the declared output type to the next step", () => {
        type Input = {name?: string};
        type Output = {name: string};

        const length = pipeline<Input, Output>().pipe((value) => {
            expect(isXEqualToY<typeof value, Output>(true)).toBe(true);

            return value.name.length;
        });

        expect(isXEqualToY<Parameters<typeof length.run>, [value: Input]>(true)).toBe(true);
        expect(isXEqualToY<ReturnType<typeof length.run>, number>(true)).toBe(true);
        expect(length.run({name: "Ada"})).toBe(3);
    });

    it("awaits a declared asynchronous output before calling the next step", async () => {
        const length = pipeline<string | Promise<string>, Promise<string>>().pipe((value) => {
            expect(isXEqualToY<typeof value, string>(true)).toBe(true);

            return value.length;
        });
        const result = length.run(Promise.resolve("value"));

        expect(isXEqualToY<typeof result, Promise<number>>(true)).toBe(true);
        expect(result).toBeInstanceOf(Promise);
        await expect(result).resolves.toBe(5);
    });

    it("does not validate or convert a value to the declared output type", () => {
        const declared = pipeline<string, number>();
        const result: unknown = declared.run("1");

        expect(result).toBe("1");
    });

    it.skip("rejects parse on identity pipelines at the type level", () => {
        const identity = pipeline<string>();

        // @ts-expect-error parse is only available when a pipeline starts with schema(...)
        identity.parse(1);
    });

    it("exposes parse only on schema-rooted pipelines at runtime", () => {
        const identity = pipeline<string>();
        const regular = pipeline((value: string) => value.trim());
        const parsed = pipeline(schema(z.string()));
        const parsedThenTransformed = parsed.pipe((value) => value.length);

        expect("parse" in identity).toBe(false);
        expect("parse" in regular).toBe(false);
        expect("parse" in parsed).toBe(true);
        expect("parse" in parsedThenTransformed).toBe(true);
    });

    it("keeps a synchronous chain synchronous", () => {
        const length = pipeline(schema(z.string()))
            .pipe((value) => value.length)
            .pipe((value) => value > 0);

        expect(isXEqualToY<ReturnType<typeof length.run>, boolean>(true)).toBe(true);
        expect(length.run("value")).toBe(true);
    });

    it("awaits an asynchronous stage before calling the next step", async () => {
        const positiveLength = pipeline(async (value: string) => value.length).pipe((length) => length > 0);

        expect(isXEqualToY<ReturnType<typeof positiveLength.run>, Promise<boolean>>(true)).toBe(true);
        await expect(positiveLength.run("value")).resolves.toBe(true);
    });

    it("accepts typed input through run and unknown input through parse", () => {
        const name = pipeline(schema(z.object({name: z.string()}))).pipe((value) => value.name);

        expect(name.run({name: "Ada"})).toBe("Ada");
        expect(name.parse({name: "Grace"})).toBe("Grace");
        expect(() => name.parse({name: 42})).toThrow();
    });

    it("transforms input through a schema or trusted output type", () => {
        const numToStr = pipeline(schema(z.number())).pipe(transform(schema(z.string()), (value) => value.toString()));
        const trusted = pipeline(schema(z.number())).pipe(transform(trust<string>(), (value) => value.toString()));

        expect(numToStr.parse(1)).toBe("1");
        expect(trusted.run(1)).toBe("1");
    });
});
