import {describe, expect, it} from "bun:test";

import {isXEqualToY, isXExtendsOfY} from "@typesec/the/test";
import z from "zod";

import {RefinementError, TransitionError} from "./errors.mjs";
import type {StateChange} from "./interfaces.mjs";
import {match} from "./match.mjs";
import {pipeline} from "./pipeline.mjs";
import {refine} from "./refine.mjs";
import {schema} from "./schema.mjs";
import {
    caught,
    type CompletedState,
    type CreatedState,
    type ManualReviewState,
    type PaymentState,
    PaymentStateSchema,
    paymentTransitions,
    type ProcessingState,
} from "./test/fixture.mjs";
import {transitions} from "./transitions.mjs";

describe("transitions", () => {
    const created: CreatedState = {id: "payment-1", status: "created", substatus: null};
    const processing: ProcessingState = {id: "payment-1", status: "processing", substatus: null};
    const manualReview: ManualReviewState = {
        id: "payment-1",
        status: "processing",
        substatus: "manual_review",
    };
    const completed: CompletedState = {id: "payment-1", status: "completed", substatus: null};

    it("resolves correlated states and exposes their metadata", () => {
        expect(paymentTransitions.resolve(created)).toBe("created");
        expect(paymentTransitions.resolve(manualReview)).toBe("manualReview");
        expect(paymentTransitions.states.manualReview).toEqual({
            name: "Manual review",
            description: "The payment requires an operator decision.",
            when: {status: "processing", substatus: "manual_review"},
            to: ["processing", "completed", "cancelled"],
        });
    });

    it("uses the schema for inference without parsing an output state again", () => {
        let parseCount = 0;
        const InputStateSchema = z.object({raw: z.literal("open")}).transform(({raw}) => {
            parseCount += 1;
            return {status: raw};
        });
        const flow = transitions(InputStateSchema, {
            open: {name: "Open", when: {status: "open"}, to: []},
        });
        const select = pipeline(schema(InputStateSchema)).pipe(
            match(flow, {
                open: (state) => state.status,
            }),
        );

        expect(isXEqualToY<ReturnType<typeof select.run>, "open">(true)).toBe(true);
        expect(select.parse({raw: "open"})).toBe("open");
        expect(parseCount).toBe(1);
    });

    it("throws STATE_NOT_FOUND when no pattern matches a valid schema value", () => {
        const partial = transitions(PaymentStateSchema, {
            created: {name: "Created", when: {status: "created", substatus: null}, to: []},
        });
        const error = caught(() => partial.resolve(completed));

        expect(error).toBeInstanceOf(TransitionError);
        expect((error as TransitionError).code).toBe("STATE_NOT_FOUND");
    });

    it("throws STATE_AMBIGUOUS with readable names when patterns overlap", () => {
        const AmbiguousSchema = z.object({kind: z.literal("same")});
        const ambiguous = transitions(AmbiguousSchema, {
            first: {name: "First state", when: {kind: "same"}, to: []},
            second: {name: "Second state", when: {kind: "same"}, to: []},
        });
        const error = caught(() => ambiguous.resolve({kind: "same"}));

        expect(error).toBeInstanceOf(TransitionError);
        expect((error as TransitionError).code).toBe("STATE_AMBIGUOUS");
        expect((error as Error).message).toContain('"First state", "Second state"');
    });

    it("rejects invalid definitions", () => {
        const unknownTarget = caught(() =>
            transitions(PaymentStateSchema, {
                created: {
                    name: "Created",
                    when: {status: "created", substatus: null},
                    to: ["missing"],
                },
            } as any),
        );
        const emptyPattern = caught(() =>
            transitions(PaymentStateSchema, {
                any: {name: "Any", when: {}, to: []},
            }),
        );

        expect((unknownTarget as TransitionError).code).toBe("INVALID_DEFINITION");
        expect((emptyPattern as TransitionError).code).toBe("INVALID_DEFINITION");
    });

    it("reports malformed JavaScript definitions as INVALID_DEFINITION", () => {
        const malformed = [
            null,
            undefined,
            {broken: {when: {status: "created"}, to: []}},
            {broken: {name: "Broken", to: []}},
            {broken: {name: "Broken", when: {status: "created"}}},
        ];

        for (const definition of malformed) {
            const error = caught(() => transitions(PaymentStateSchema, definition as any));

            expect(error).toBeInstanceOf(TransitionError);
            expect((error as TransitionError).code).toBe("INVALID_DEFINITION");
        }
    });

    it("checks allowed, forbidden, and explicit self-transitions", () => {
        expect(paymentTransitions.can(created, processing)).toBe(true);
        expect(paymentTransitions.can(created, completed)).toBe(false);
        expect(paymentTransitions.can(processing, processing)).toBe(false);

        const self = transitions(z.object({status: z.literal("active")}), {
            active: {name: "Active", when: {status: "active"}, to: ["active"]},
        });

        expect(self.can({status: "active"}, {status: "active"})).toBe(true);
    });

    it("asserts forbidden transitions with readable names", () => {
        const error = caught(() => paymentTransitions.assert(processing, created));

        expect(error).toBeInstanceOf(TransitionError);
        expect((error as TransitionError).code).toBe("TRANSITION_NOT_ALLOWED");
        expect((error as Error).message).toBe('Transition from "Processing" to "Created" is not allowed');
    });

    it("refines an allowed state change", () => {
        const validate = pipeline<StateChange<PaymentState>>().pipe(refine(paymentTransitions));
        const change = {from: created, to: processing};
        const result = validate.run(change);

        type AllowedChange = ReturnType<typeof validate.run>;
        expect(isXExtendsOfY<{from: CreatedState; to: ProcessingState}, AllowedChange>(true)).toBe(true);
        expect(isXExtendsOfY<{from: CreatedState; to: CompletedState}, AllowedChange>(false)).toBe(false);
        expect(result).toBe(change as typeof result);
        expect(() => validate.run({from: created, to: completed})).toThrow(TransitionError);
    });

    it("refines one state by its key", () => {
        const selectManualReview = pipeline<PaymentState>().pipe(refine(paymentTransitions, "manualReview"));

        expect(isXExtendsOfY<ReturnType<typeof selectManualReview.run>, ManualReviewState>(true)).toBe(true);
        expect(isXExtendsOfY<ManualReviewState, ReturnType<typeof selectManualReview.run>>(true)).toBe(true);
        expect(selectManualReview.run(manualReview)).toBe(manualReview);
        expect(() => selectManualReview.run(processing)).toThrow(RefinementError);
    });

    it("propagates resolution errors through transition operations", () => {
        const partial = transitions(PaymentStateSchema, {
            created: {name: "Created", when: {status: "created", substatus: null}, to: []},
        });
        const validateChange = refine(partial);
        const selectCreated = refine(partial, "created");
        const actions = [
            () => partial.can(created, completed),
            () => partial.assert(created, completed),
            () => validateChange({from: created, to: completed}),
            () => selectCreated(completed),
        ];

        for (const action of actions) {
            const error = caught(action);

            expect(error).toBeInstanceOf(TransitionError);
            expect((error as TransitionError).code).toBe("STATE_NOT_FOUND");
        }
    });
});
