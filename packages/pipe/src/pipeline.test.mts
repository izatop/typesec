import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {ParsedPipeline, Pipeline} from "./class/Pipeline.mjs";
import {context} from "./context.mjs";
import {RefinementError} from "./errors.mjs";
import {issue} from "./issue.mjs";
import {pipeline} from "./pipeline.mjs";
import {refine} from "./refine.mjs";
import {schema} from "./schema.mjs";
import {transform} from "./transform.mjs";
import {trust} from "./trust.mjs";

describe("pipeline", () => {
    it("starts with an identity step", () => {
        const identity = pipeline<string>();

        expect(isXEqualToY<ReturnType<typeof identity.run>, string>(true)).toBe(true);
        expect(identity.run("value")).toBe("value");
    });

    it("gives the input to the first step and leaves intermediate types free", () => {
        const declared = pipeline<string, {id: string}>()
            .pipe((value) => {
                expect(isXEqualToY<typeof value, string>(true)).toBe(true);

                return value.length;
            })
            .pipe((length) => {
                expect(isXEqualToY<typeof length, number>(true)).toBe(true);

                return {id: `id-${length}`, extra: true};
            });
        const result = declared.run("value");

        expect(isXEqualToY<Parameters<typeof declared.run>, [value: string]>(true)).toBe(true);
        expect(isXEqualToY<typeof result, {id: string}>(true)).toBe(true);
        expect(result).toEqual({id: "id-5", extra: true} as {id: string});
        expect("parse" in declared).toBe(false);
    });

    it("runs a declared pipeline without steps when the input already fits the output", () => {
        const declared = pipeline<"open", string>();
        const result = declared.run("open");

        expect(isXEqualToY<typeof result, string>(true)).toBe(true);
        expect(result).toBe("open");
    });

    it("promises the declared output after an asynchronous step", async () => {
        const declared = pipeline<string, number>()
            .pipe(async (value) => value.trim())
            .pipe((value) => {
                expect(isXEqualToY<typeof value, string>(true)).toBe(true);

                return value.length;
            });
        const result = declared.run(" value ");

        expect(isXEqualToY<typeof result, Promise<number>>(true)).toBe(true);
        expect(result).toBeInstanceOf(Promise);
        await expect(result).resolves.toBe(5);
    });

    it("narrows the current value of a declared pipeline with a pattern", () => {
        const declared = pipeline<{kind: "a" | "b"}, "a">()
            .pipe(refine({kind: "a"}))
            .pipe((value) => value.kind);

        expect(declared.run({kind: "a"})).toBe("a");
        expect(() => declared.run({kind: "b"})).toThrow(RefinementError);
    });

    it("validates only the final result with the output schema", () => {
        const validated: unknown[] = [];
        const Output = z.string().transform((value) => {
            validated.push(value);

            return value.length;
        });
        const flow = pipeline(schema(z.number()), schema(Output))
            .pipe((value) => {
                expect(isXEqualToY<typeof value, number>(true)).toBe(true);

                return {value};
            })
            .pipe(({value}) => "x".repeat(value));
        const result = flow.run(3);

        expect(isXEqualToY<typeof result, number>(true)).toBe(true);
        expect(isXEqualToY<ReturnType<typeof flow.parse>, number>(true)).toBe(true);
        expect(result).toBe(3);
        expect(validated).toEqual(["xxx"]);
        expect(flow.parse(2)).toBe(2);
        expect(validated).toEqual(["xxx", "xx"]);
    });

    it("rejects an invalid final result from run and parse", () => {
        const flow = pipeline(schema(z.number()), schema(z.number().positive())).pipe((value) => value - 1);

        expect(flow.run(2)).toBe(1);
        expect(() => flow.run(1)).toThrow(z.ZodError);
        expect(() => flow.parse(1)).toThrow(z.ZodError);
    });

    it("validates the resolved result of an asynchronous step", async () => {
        const flow = pipeline(schema(z.number()), schema(z.number().positive())).pipe(async (value) => value - 1);

        expect(isXEqualToY<ReturnType<typeof flow.run>, Promise<number>>(true)).toBe(true);
        await expect(flow.run(2)).resolves.toBe(1);
        await expect(flow.run(1)).rejects.toThrow(z.ZodError);
    });

    it("validates the output of a typed input", () => {
        const flow = pipeline(trust<string>(), schema(z.number().positive())).pipe((value) => value.length);

        expect(isXEqualToY<Parameters<typeof flow.run>, [value: string]>(true)).toBe(true);
        expect("parse" in flow).toBe(false);
        expect(flow.run("value")).toBe(5);
        expect(() => flow.run("")).toThrow(z.ZodError);
    });

    it("replaces the error of the output schema through issue", () => {
        const output = issue(schema(z.number().positive()), "Bad result");
        const flow = pipeline(schema(z.number()), output).pipe((value) => value - 1);

        expect(flow.run(2)).toBe(1);
        expect(() => flow.run(1)).toThrow("Bad result");
    });

    it("keeps the output schema in every branch of a shared pipeline", () => {
        const root = pipeline(schema(z.number()), schema(z.number().positive()));
        const increment = root.pipe((value) => value + 1);
        const negate = root.pipe((value) => -value);

        expect(increment.run(1)).toBe(2);
        expect(() => negate.run(1)).toThrow(z.ZodError);
        expect(root.run(1)).toBe(1);
    });

    it.skip("rejects parse on identity pipelines at the type level", () => {
        const identity = pipeline<string>();

        // @ts-expect-error parse is only available when a pipeline starts with schema(...)
        identity.parse(1);
    });

    it("exposes parse only on schema-rooted pipelines at runtime", () => {
        const identity = pipeline<string>();
        const regular = pipeline((value: string) => value.trim());
        const transformed = pipeline(transform(schema(z.string()), (value: number) => value.toString()));
        const parsed = pipeline(schema(z.string()));
        const parsedThenTransformed = parsed.pipe((value) => value.length);

        expect("parse" in identity).toBe(false);
        expect("parse" in regular).toBe(false);
        expect("parse" in transformed).toBe(false);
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

    it("creates instances of the exported classes at every step", () => {
        const typed = pipeline((value: string) => value.length);
        const parsed = pipeline(schema(z.string()));
        const declared = pipeline<string, number>();
        const contextual = context({offset: 1})(schema(z.number()));

        for (const created of [typed, parsed, declared, contextual]) {
            expect(created).toBeInstanceOf(Pipeline);
        }

        expect(typed.pipe((length) => length + 1)).toBeInstanceOf(Pipeline);
        expect(declared.pipe((value) => value.length)).toBeInstanceOf(Pipeline);
        expect(parsed.pipe((value) => value.length)).toBeInstanceOf(ParsedPipeline);
        expect(contextual.pipe((value, {offset}) => value + offset)).toBeInstanceOf(ParsedPipeline);

        expect(typed).not.toBeInstanceOf(ParsedPipeline);
        expect(pipeline).not.toBeInstanceOf(Pipeline);
        expect({pipe: () => {}, run: () => {}}).not.toBeInstanceOf(Pipeline);
    });

    it("narrows an unknown value to a pipeline that can run", () => {
        const value: unknown = pipeline((input: string) => input.length);

        if (!(value instanceof Pipeline)) {
            throw new Error("Expected a pipeline");
        }

        expect(value.run("value")).toBe(5);
    });

    it("recognizes itself and the pipelines created from it", () => {
        const input = schema(z.string());
        const output = schema(z.number());
        const origin = pipeline(input, output);
        const child = origin.pipe((value) => value.length);
        const sibling = origin.pipe((value) => value.trim());
        const grandchild = child.pipe((length) => length + 1);

        expect(origin.isOriginOf(origin)).toBe(true);
        expect(origin.isOriginOf(child)).toBe(true);
        expect(origin.isOriginOf(grandchild)).toBe(true);
        expect(child.isOriginOf(grandchild)).toBe(true);

        expect(child.isOriginOf(origin)).toBe(false);
        expect(child.isOriginOf(sibling)).toBe(false);
        expect(origin.isOriginOf(pipeline(input, output))).toBe(false);
        expect(origin.isOriginOf({run: child.run, pipe: child.pipe})).toBe(false);
        expect(origin.isOriginOf(undefined)).toBe(false);
    });

    it("narrows a derived pipeline to the declared input and output", async () => {
        const origin = pipeline(schema(z.string()), schema(z.number()));
        const sync: unknown = origin.pipe((value) => value.length);
        const async: unknown = origin.pipe(async (value) => value.length);
        const incomplete: unknown = origin.pipe((value) => value.trim());

        if (!origin.isOriginOf(sync) || !origin.isOriginOf(async) || !origin.isOriginOf(incomplete)) {
            throw new Error("Expected derived pipelines");
        }

        expect(isXEqualToY<Parameters<typeof sync.run>, [value: string]>(true)).toBe(true);
        expect(isXEqualToY<ReturnType<typeof sync.run>, number | Promise<number>>(true)).toBe(true);
        expect(isXEqualToY<ReturnType<typeof sync.parse>, number | Promise<number>>(true)).toBe(true);

        expect(sync.run("value")).toBe(5);
        expect(await async.run("value")).toBe(5);
        expect(() => incomplete.run("value")).toThrow(z.ZodError);
    });

    it("narrows the current value with a schema", async () => {
        const params: Record<string, string> = {id: "7"};
        const byId = schema(z.object({id: z.string()}));

        const plain = pipeline<Record<string, string>>().pipe(byId);
        const parsed = pipeline(schema(z.unknown())).pipe(byId);
        const declared = pipeline<Record<string, string>, string>()
            .pipe(async (value) => value)
            .pipe(byId)
            .pipe(({id}) => id);
        const contextual = context({prefix: "p-"})<Record<string, string>>()
            .pipe(byId)
            .pipe(({id}, ctx) => ctx.prefix + id);
        const coerced = pipeline<Record<string, string>>().pipe(schema(z.object({id: z.coerce.number<string>()})));

        expect(isXEqualToY<ReturnType<typeof plain.run>, {id: string}>(true)).toBe(true);
        expect(isXEqualToY<ReturnType<typeof parsed.parse>, {id: string}>(true)).toBe(true);
        expect(isXEqualToY<ReturnType<typeof declared.run>, Promise<string>>(true)).toBe(true);
        expect(isXEqualToY<ReturnType<typeof coerced.run>, {id: number}>(true)).toBe(true);

        expect(plain.run(params)).toEqual({id: "7"});
        expect(parsed.parse(params)).toEqual({id: "7"});
        expect(await declared.run(params)).toBe("7");
        expect(contextual.run(params)).toBe("p-7");
        expect(coerced.run(params)).toEqual({id: 7});
        expect(() => plain.run({name: "value"})).toThrow(z.ZodError);
    });

    it("narrows the current value with a schema that has a custom error", () => {
        const byId = issue(schema(z.object({id: z.string()})), "Bad parameters");
        const flow = pipeline<Record<string, string>>().pipe(byId);

        expect(isXEqualToY<ReturnType<typeof flow.run>, {id: string}>(true)).toBe(true);
        expect(flow.run({id: "7"})).toEqual({id: "7"});
        expect(() => flow.run({name: "value"})).toThrow("Bad parameters");
    });
});
