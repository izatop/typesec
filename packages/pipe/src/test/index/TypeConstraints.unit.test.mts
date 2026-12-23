import {describe, it} from "bun:test";

import z from "zod";

import {context, issue, match, pipeline, refine, schema, transitions} from "../../index.mjs";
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
});
