import z from "zod";

import {transitions} from "../transitions.mjs";

export const PaymentStateSchema = z.discriminatedUnion("status", [
    z.object({
        id: z.string(),
        status: z.literal("created"),
        substatus: z.null(),
    }),
    z.object({
        id: z.string(),
        status: z.literal("processing"),
        substatus: z.union([z.null(), z.literal("manual_review")]),
    }),
    z.object({
        id: z.string(),
        status: z.literal("completed"),
        substatus: z.null(),
    }),
    z.object({
        id: z.string(),
        status: z.literal("cancelled"),
        substatus: z.null(),
    }),
]);

export type PaymentState = z.output<typeof PaymentStateSchema>;
export type CreatedState = PaymentState & {status: "created"; substatus: null};
export type ProcessingState = PaymentState & {status: "processing"; substatus: null};
export type ManualReviewState = PaymentState & {status: "processing"; substatus: "manual_review"};
export type CompletedState = PaymentState & {status: "completed"; substatus: null};

export const paymentTransitions = transitions(PaymentStateSchema, {
    created: {
        name: "Created",
        description: "The payment has not started processing.",
        when: {status: "created", substatus: null},
        to: ["processing", "cancelled"],
    },
    processing: {
        name: "Processing",
        when: {status: "processing", substatus: null},
        to: ["manualReview", "completed", "cancelled"],
    },
    manualReview: {
        name: "Manual review",
        description: "The payment requires an operator decision.",
        when: {status: "processing", substatus: "manual_review"},
        to: ["processing", "completed", "cancelled"],
    },
    completed: {
        name: "Completed",
        when: {status: "completed", substatus: null},
        to: [],
    },
    cancelled: {
        name: "Cancelled",
        when: {status: "cancelled", substatus: null},
        to: [],
    },
});

export function caught(action: () => unknown): unknown {
    try {
        action();
    } catch (error) {
        return error;
    }

    return new Error("Expected action to throw");
}
