import {describe, expect, it} from "bun:test";

import {TaskController} from "../../controller/TaskController.mts";
import {TestController} from "../TestController.mts";

describe("TaskController error paths", () => {
    it("records the deepest task path without changing the original error stack", async () => {
        await using root = new TestController();
        const failure = new Error("PDF failed");
        const stack = failure.stack;

        await using report = root.spawn("Report");
        await using _first = report.spawn("Report Query 0");
        await using query = report.spawn("Report Query 1");
        await using pdf = query.spawn("Generation PDF");

        const pending = report.with(() =>
            query.with(() =>
                pdf.with(async () => {
                    await Promise.resolve();
                    throw failure;
                }),
            ),
        );

        await expect(pending).rejects.toBe(failure);
        expect(failure.stack).toBe(stack);
        expect(TaskController.getPath(failure)).toBe(
            "Runtime [0, 0] -> Report [1, 0] -> Report Query 1 [2, 1] -> Generation PDF [3, 0]",
        );
    });

    it("uses the explicit context for synchronous failures and keeps unnamed levels", async () => {
        await using root = new TestController();
        await using child = root.spawn();
        await using query = child.spawn("Query");
        const failure = new Error("Query failed");

        const fail = () => {
            throw failure;
        };

        expect(() => root.with(fail, query)).toThrow(failure);
        expect(TaskController.getPath(failure)).toBe("Runtime [0, 0] -> [1, 0] -> Query [2, 0]");
    });

    it("records paths for frozen objects and skips invalid WeakMap keys", async () => {
        await using root = new TestController();
        const reason = Object.freeze({code: 42});
        expect(TaskController.getPath(reason)).toBeUndefined();
        await expect(root.run(() => Promise.reject(reason))).rejects.toBe(reason);
        expect(TaskController.getPath(reason)).toBe("Runtime [0, 0] -> [1, 0]");

        for (const value of ["failed", null, Symbol.for("failed")]) {
            await expect(root.run(() => Promise.reject(value))).rejects.toBe(value);
            expect(TaskController.getPath(value)).toBeUndefined();
        }
    });
});
