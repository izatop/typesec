import {describe, it} from "bun:test";

import z from "zod";

import {context, issue, match, pipeline, refine, schema, transitions, trust} from "../../index.mjs";
import {PaymentStateSchema, paymentTransitions} from "../fixture.mjs";

describe("type constraints", () => {
    it.skip("rejects incompatible patterns and incomplete transition APIs", () => {
        const operations = pipeline<{kind: "avg" | "min"}>();

        // @ts-expect-error refinement values must be compatible with the pipeline input
        operations.pipe(refine({kind: "bogus"}));

        const onlyA = refine({kind: "a"});

        // @ts-expect-error a direct pattern step call must validate the input value
        onlyA({kind: "b"} as const);

        type Branch = {kind: "a"; a: number} | {kind: "b"; b: string};
        const branches = pipeline<Branch>();

        // @ts-expect-error a pattern cannot combine fields from different union branches
        branches.pipe(refine({kind: "a", b: "cross-branch"}));

        const BranchSchema = z.discriminatedUnion("kind", [
            z.object({kind: z.literal("a"), a: z.number()}),
            z.object({kind: z.literal("b"), b: z.string()}),
        ]);

        transitions(BranchSchema, {
            // @ts-expect-error transition patterns cannot combine fields from different schema branches
            broken: {name: "Broken", when: {kind: "a", b: "cross-branch"}, to: []},
        });

        transitions(PaymentStateSchema, {
            // @ts-expect-error transition patterns cannot contain fields outside the schema output
            broken: {name: "Broken", when: {status: "created", bogus: true}, to: []},
        });

        transitions(PaymentStateSchema, {
            // @ts-expect-error correlated schema fields cannot form an impossible state pattern
            broken: {name: "Broken", when: {status: "created", substatus: "manual_review"}, to: []},
        });

        transitions(PaymentStateSchema, {
            broken: {
                name: "Broken",
                when: {status: "created", substatus: null},
                // @ts-expect-error transition targets must reference a key from the same definition
                to: ["missing"],
            },
        });

        // @ts-expect-error match handlers must cover every transition key
        match(paymentTransitions, {created: () => "created"});

        // @ts-expect-error a pipeline without a context has no second argument to give a step
        pipeline<string>().pipe((value: string, ctx: {prefix: string}) => ctx.prefix + value);

        const withStore = context({prefix: "p-"});

        // @ts-expect-error the context type is fixed by the starter, not by the step
        withStore(schema(z.string())).pipe((value: string, ctx: {missing: number}) => ctx.missing + value);

        // @ts-expect-error issue is built before pipe can type it, so its step must annotate both parameters
        withStore(schema(z.string())).pipe(issue((value, ctx) => ctx.prefix + value, "fail"));
    });

    it.skip("rejects run and parse until the last step returns the declared output", () => {
        const declared = pipeline<string, {id: string}>();

        // @ts-expect-error the input is not the declared output
        declared.run("value");

        const incomplete = declared.pipe((value) => value.length);

        // @ts-expect-error the last step returns a number
        incomplete.run("value");

        // @ts-expect-error an incomplete pipeline is not a runner of the declared output
        const _runner: {run(value: string): {id: string}} = incomplete;

        const complete: {run(value: string): {id: string}} = incomplete.pipe((length) => ({id: `${length}`}));
        complete.run("value");

        const parsed = pipeline(schema(z.string()), schema(z.object({id: z.string()}))).pipe((value) => value.length);

        // @ts-expect-error the output schema does not accept a number
        parsed.run("value");

        // @ts-expect-error the output schema does not accept a number
        parsed.parse("value");

        // @ts-expect-error an asynchronous step must also resolve to the declared output
        declared.pipe(async (value) => value.length).run("value");

        const contextual = context({prefix: "p-"})<string, number>().pipe((value, ctx) => ctx.prefix + value);

        // @ts-expect-error the last step returns a string
        contextual.run("value");
    });

    it.skip("rejects a schema step that does not narrow the current value", () => {
        const length = pipeline<string>().pipe((value) => value.length);

        // @ts-expect-error a string schema cannot follow a number
        length.pipe(schema(z.string()));

        const declared = pipeline<Record<string, string>, string>();

        // @ts-expect-error the schema requires a number where the current value has strings
        declared.pipe(schema(z.object({id: z.number()})));

        // @ts-expect-error trust does not validate its input, so it cannot narrow the value
        declared.pipe(trust<{id: string}>());

        // @ts-expect-error an ordinary function does not validate its input, so it cannot narrow the value
        declared.pipe((value: {id: string}) => value.id);
    });
});
