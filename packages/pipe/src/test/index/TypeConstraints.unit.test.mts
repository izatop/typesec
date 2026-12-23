import {describe, expect, it} from "bun:test";

import {isXEqualToY, isXExtendsOfY} from "@typesec/the/test";
import z from "zod";

import {
    type CompatiblePattern,
    context,
    issue,
    type MapMatchHandlers,
    match,
    type NarrowingStep,
    type OutputMismatch,
    pipeline,
    refine,
    RefinementError,
    type RegularStep,
    schema,
    type TransitionDefinition,
    TransitionError,
    transitions,
    trust,
    type ValidateTransitionDefinition,
} from "../../index.mjs";
import {PaymentStateSchema, paymentTransitions} from "../fixture.mjs";

describe("type constraints", () => {
    it("rejects patterns that cannot match the value", () => {
        type Operation = {kind: "avg" | "min"};
        type Branch = {kind: "a"; a: number} | {kind: "b"; b: string};

        expect(isXEqualToY<CompatiblePattern<Operation, {kind: "avg"}>, unknown>(true)).toBe(true);
        expect(isXEqualToY<CompatiblePattern<Operation, {kind: "bogus"}>, never>(true)).toBe(true);

        // A pattern cannot combine fields from different branches of a union.
        expect(isXEqualToY<CompatiblePattern<Branch, {kind: "b"; b: string}>, unknown>(true)).toBe(true);
        expect(isXEqualToY<CompatiblePattern<Branch, {kind: "a"; b: string}>, never>(true)).toBe(true);
    });

    it("rejects transition definitions that the state cannot have", () => {
        type State = z.output<typeof PaymentStateSchema>;
        type Definition<TWhen> = {state: {name: string; when: TWhen; to: []}};
        type Validated<TWhen> = ValidateTransitionDefinition<State, Definition<TWhen>>["state"];

        type Valid = {status: "created"; substatus: null};
        type UnknownField = {status: "created"; bogus: true};
        type ImpossibleState = {status: "created"; substatus: "manual_review"};

        expect(isXEqualToY<Validated<Valid>, Definition<Valid>["state"]>(true)).toBe(true);
        expect(isXEqualToY<Validated<UnknownField>, never>(true)).toBe(true);
        expect(isXEqualToY<Validated<ImpossibleState>, never>(true)).toBe(true);

        // A transition can only lead to a state of the same definition.
        type To<TTarget> = {state: {name: string; when: Valid; to: TTarget[]}};
        expect(isXExtendsOfY<To<"state">, TransitionDefinition<State, "state">>(true)).toBe(true);
        expect(isXExtendsOfY<To<"missing">, TransitionDefinition<State, "state">>(false)).toBe(false);
    });

    it("requires a match handler for every state", () => {
        type Handlers = MapMatchHandlers<typeof paymentTransitions, string>;

        expect(isXExtendsOfY<Record<keyof Handlers, () => string>, Handlers>(true)).toBe(true);
        expect(isXExtendsOfY<{created: () => string}, Handlers>(false)).toBe(false);
    });

    it("fixes the context type in the starter and not in the step", () => {
        type Context = {prefix: string};
        type ContextStep = (value: string, ctx: Context) => string;
        type OtherStep = (value: string, ctx: {missing: number}) => string;

        expect(isXExtendsOfY<ContextStep, RegularStep<string, string, Context>>(true)).toBe(true);
        expect(isXExtendsOfY<OtherStep, RegularStep<string, string, Context>>(false)).toBe(false);
        expect(isXExtendsOfY<ContextStep, RegularStep<string, string>>(false)).toBe(false);
    });

    it("requires annotations in an issue step that uses the context", () => {
        const flow = context({prefix: "p-"})(schema(z.string())).pipe(
            // @ts-expect-error issue is built before pipe can type it, so its step must annotate both parameters
            issue((value, ctx) => ctx.prefix + value, "fail"),
        );

        expect(flow.run("1")).toBe("p-1");
    });

    it("rejects run and parse until the last step returns the declared output", () => {
        type User = {id: string};
        type Runner = {run(value: string): User};

        const declared = pipeline<string, User>();
        const incomplete = declared.pipe((value) => value.length);
        const complete = incomplete.pipe((length) => ({id: `${length}`}));
        const asynchronous = declared.pipe(async (value) => value.length);
        const parsed = pipeline(schema(z.string()), schema(z.object({id: z.string()}))).pipe((value) => value.length);
        const contextual = context({prefix: "p-"})<string, number>().pipe((value, ctx) => ctx.prefix + value);

        expect(isXEqualToY<typeof declared.run, OutputMismatch<string, User>>(true)).toBe(true);
        expect(isXEqualToY<typeof incomplete.run, OutputMismatch<number, User>>(true)).toBe(true);
        expect(isXEqualToY<typeof asynchronous.run, OutputMismatch<number, User>>(true)).toBe(true);
        expect(isXEqualToY<typeof parsed.run, OutputMismatch<number, User>>(true)).toBe(true);
        expect(isXEqualToY<typeof parsed.parse, OutputMismatch<number, User>>(true)).toBe(true);
        expect(isXEqualToY<typeof contextual.run, OutputMismatch<string, number>>(true)).toBe(true);

        expect(isXExtendsOfY<typeof incomplete, Runner>(false)).toBe(false);
        expect(isXExtendsOfY<typeof complete, Runner>(true)).toBe(true);
        expect(complete.run("value")).toEqual({id: "5"});
    });

    it("rejects a step that does not narrow the current value", () => {
        type Params = Record<string, string>;
        type User = {id: string};

        const text = schema(z.string());
        const byId = schema(z.object({id: z.string()}));
        const byNumber = schema(z.object({id: z.number()}));
        const trusted = trust<User>();

        expect(isXExtendsOfY<typeof byId, NarrowingStep<Params, User, User>>(true)).toBe(true);
        expect(isXExtendsOfY<typeof text, NarrowingStep<number, string, string>>(false)).toBe(false);
        expect(isXExtendsOfY<typeof byNumber, NarrowingStep<Params, {id: number}, {id: number}>>(false)).toBe(false);

        // Without a schema, nothing validates the value, so the step cannot narrow it.
        expect(isXExtendsOfY<typeof trusted, NarrowingStep<Params, User, User>>(false)).toBe(false);
        expect(isXExtendsOfY<typeof trusted, RegularStep<Params, User>>(false)).toBe(false);
    });

    it("applies the constraints to calls of pipe", () => {
        const avg = {kind: "avg"} as const;
        const operations = pipeline<{kind: "avg" | "min"}>();
        const declaredOperations = pipeline<{kind: "avg" | "min"}, unknown>();
        const params = pipeline<Record<string, string>>();
        const declaredParams = pipeline<Record<string, string>, unknown>();
        const bogus = refine({kind: "bogus"});
        const byNumber = schema(z.object({id: z.number()}));

        // @ts-expect-error the value cannot match the pattern
        expect(() => operations.pipe(bogus).run(avg)).toThrow(RefinementError);
        // @ts-expect-error the value cannot match the pattern
        expect(() => declaredOperations.pipe(bogus).run(avg)).toThrow(RefinementError);
        // @ts-expect-error a direct call of a pattern step has the same constraint
        expect(() => bogus(avg)).toThrow(RefinementError);

        // @ts-expect-error the schema requires a number where the current value has strings
        expect(() => params.pipe(byNumber).run({id: "1"})).toThrow(z.ZodError);
        // @ts-expect-error the schema requires a number where the current value has strings
        expect(() => declaredParams.pipe(byNumber).run({id: "1"})).toThrow(z.ZodError);
    });

    it("applies the constraints to calls of transitions and match", () => {
        const when = {status: "created", substatus: null} as const;
        const created = {id: "1", ...when} as const;
        const processing = {id: "1", status: "processing", substatus: null} as const;

        expect(() =>
            transitions(PaymentStateSchema, {
                // @ts-expect-error a transition can only lead to a state of the same definition
                created: {name: "Created", when, to: ["missing"]},
            }),
        ).toThrow(TransitionError);

        const unreachable = transitions(PaymentStateSchema, {
            // @ts-expect-error the state has no such field
            created: {name: "Created", when: {...when, bogus: true}, to: []},
        });
        expect(() => unreachable.assert(created, created)).toThrow(TransitionError);

        // @ts-expect-error the handlers must cover every state
        const incomplete = match(paymentTransitions, {created: () => "created"});
        expect(() => incomplete(processing)).toThrow();
    });
});
