import {describe, expect, it} from "bun:test";

import {isXEqualToY, isXExtendsOfY} from "@typesec/the/test";

import {match} from "./match.mjs";
import {type ManualReviewState, paymentTransitions} from "./test/fixture.mjs";

describe("match", () => {
    it("runs exactly one handler selected by state", () => {
        const selected: string[] = [];
        const select = match(paymentTransitions, {
            created: () => {
                selected.push("created");
                return 1;
            },
            processing: () => {
                selected.push("processing");
                return 2;
            },
            manualReview: () => {
                selected.push("manualReview");
                return 3;
            },
            completed: () => {
                selected.push("completed");
                return 4;
            },
            cancelled: () => {
                selected.push("cancelled");
                return 5;
            },
        });
        const result = select({id: "payment-1", status: "processing", substatus: "manual_review"});

        expect(isXEqualToY<ReturnType<typeof select>, 1 | 2 | 3 | 4 | 5>(true)).toBe(true);
        expect(result).toBe(3);
        expect(selected).toEqual(["manualReview"]);
    });

    it("passes a narrowed state to each handler", () => {
        const select = match(paymentTransitions, {
            created: (state) => state.status,
            processing: (state) => state.substatus,
            manualReview: (state) => {
                expect(isXExtendsOfY<typeof state, ManualReviewState>(true)).toBe(true);
                return state.substatus;
            },
            completed: (state) => state.status,
            cancelled: (state) => state.status,
        });

        expect(select({id: "payment-1", status: "processing", substatus: "manual_review"})).toBe("manual_review");
    });

    it("returns asynchronous handler results and propagates handler errors", async () => {
        const failure = new Error("handler failed");
        const asyncSelect = match(paymentTransitions, {
            created: async () => "started",
            processing: () => "processing",
            manualReview: () => "review",
            completed: () => "completed",
            cancelled: () => "cancelled",
        });
        const failingSelect = match(paymentTransitions, {
            created: () => "created",
            processing: () => "processing",
            manualReview: () => {
                throw failure;
            },
            completed: () => "completed",
            cancelled: () => "cancelled",
        });

        expect(
            isXEqualToY<
                ReturnType<typeof asyncSelect>,
                Promise<"started"> | "processing" | "review" | "completed" | "cancelled"
            >(true),
        ).toBe(true);
        await expect(asyncSelect({id: "payment-1", status: "created", substatus: null})).resolves.toBe("started");

        const allAsyncSelect = match(paymentTransitions, {
            created: async () => "created",
            processing: async () => "processing",
            manualReview: async () => "review",
            completed: async () => "completed",
            cancelled: async () => "cancelled",
        });

        expect(
            isXEqualToY<
                ReturnType<typeof allAsyncSelect>,
                Promise<"created" | "processing" | "review" | "completed" | "cancelled">
            >(true),
        ).toBe(true);
        await expect(allAsyncSelect({id: "payment-1", status: "created", substatus: null})).resolves.toBe("created");

        const mixedAsyncSelect = match(paymentTransitions, {
            created: async () => "created",
            processing: async () => "processing",
            manualReview: () => "review",
            completed: () => "completed",
            cancelled: () => "cancelled",
        });

        expect(
            isXEqualToY<
                ReturnType<typeof mixedAsyncSelect>,
                Promise<"created" | "processing"> | "review" | "completed" | "cancelled"
            >(true),
        ).toBe(true);
        expect(() => failingSelect({id: "payment-1", status: "processing", substatus: "manual_review"})).toThrow(
            failure,
        );
    });
});
