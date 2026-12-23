import {afterEach, beforeEach, describe, expect, jest, test} from "bun:test";

import {ApplicationException} from "@typesec/the";

import {DeadlineTimeout} from "./DeadlineTimeout.mjs";

describe("DeadlineTimeout", () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    test("race returns the value when the input resolves just before the deadline", async () => {
        const pending = Promise.withResolvers<string>();

        const result = new DeadlineTimeout(100).race(pending.promise);

        jest.advanceTimersByTime(99);
        pending.resolve("done");

        await expect(result).resolves.toBe("done");
    });

    test("race propagates an input rejection and clears the timer", async () => {
        const failure = new Error("task failed");

        const result = new DeadlineTimeout(100).race(Promise.reject(failure));

        await expect(result).rejects.toBe(failure);
        expect(jest.getTimerCount()).toBe(0);
    });

    test("race rejects at the deadline with its default exception", async () => {
        const pending = Promise.withResolvers<string>();

        const result = new DeadlineTimeout(100).race(pending.promise);

        jest.advanceTimersByTime(100);
        pending.resolve("too late");

        await expect(result).rejects.toBeInstanceOf(ApplicationException);
        await expect(result).rejects.toThrow("Deadline timeout exceeded");
    });

    test("race rejects with the supplied deadline reason", async () => {
        const reason = new ApplicationException("custom deadline");

        const result = new DeadlineTimeout(100).race(Promise.withResolvers().promise, reason);

        jest.advanceTimersByTime(100);
        await expect(result).rejects.toBe(reason);
    });

    test("allSettled returns fulfilled and rejected results in input order", async () => {
        const first = Promise.withResolvers<string>();
        const failure = new Error("task failed");

        const result = new DeadlineTimeout(100).allSettled([first.promise, Promise.reject(failure)]);

        first.resolve("done");

        await expect(result).resolves.toEqual([
            {status: "fulfilled", value: "done"},
            {status: "rejected", reason: failure},
        ]);
    });

    test("allSettled resolves an empty input to an empty array", async () => {
        await expect(new DeadlineTimeout(100).allSettled([])).resolves.toEqual([]);
    });

    test("allSettled rejects with its default exception when an input misses the deadline", async () => {
        const result = new DeadlineTimeout(100).allSettled([
            Promise.resolve(1),
            Promise.withResolvers<number>().promise,
        ]);

        jest.advanceTimersByTime(100);
        await expect(result).rejects.toBeInstanceOf(ApplicationException);
        await expect(result).rejects.toThrow("Timeout exceeded");
    });

    test("allSettled forwards the supplied deadline reason", async () => {
        const reason = new ApplicationException("batch deadline");

        const result = new DeadlineTimeout(100).allSettled([Promise.withResolvers().promise], reason);

        jest.advanceTimersByTime(100);
        await expect(result).rejects.toBe(reason);
    });
});
