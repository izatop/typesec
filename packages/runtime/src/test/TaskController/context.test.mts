import {describe, expect, it} from "bun:test";

import {use} from "../../runtime.mts";
import {TestController} from "../TestController.mts";

describe("TaskController context", () => {
    it("restores the surrounding context after an explicit context rejects", async () => {
        await using root = new TestController();
        await using child = root.spawn();
        const previous = use();
        const failure = new Error("Context failed");

        await root.with(async () => {
            expect(use()).toBe(root);
            const pending = root.with(async () => {
                await Promise.resolve();
                expect(use()).toBe(child);
                throw failure;
            }, child);

            await expect(pending).rejects.toBe(failure);
            expect(use()).toBe(root);
        });

        expect(use()).toBe(previous);
    });

    it("keeps overlapping tasks in separate contexts while they finish in reverse order", async () => {
        await using root = new TestController();
        const gate = Promise.withResolvers<void>();
        const first = root.run(async () => {
            const child = use();
            await gate.promise;
            expect(use()).toBe(child);
            expect(child.stack.serial).toBe(0);
            return null;
        });

        try {
            await root.run(async () => {
                await Promise.resolve();
                expect(use().stack.serial).toBe(1);
                expect(root.size).toBe(2);
                return null;
            });
            expect(root.size).toBe(1);
        } finally {
            gate.resolve();
            await first;
        }

        expect(root.size).toBe(0);
    });
});
