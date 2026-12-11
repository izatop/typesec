import {describe, expect, test} from "bun:test";

import {DeferredBatch} from "../async.mjs";

describe("DeferredBatch", () => {
    test("defers cleanup and preserves enqueue order and duplicates", async () => {
        const batches: number[][] = [];
        const queue = new DeferredBatch<number>((items) => {
            batches.push([...items]);
        });

        const done = [queue.enqueue(2), queue.enqueue(1), queue.enqueue(2)];
        expect(batches).toEqual([]);

        await Promise.all(done);
        expect(batches).toEqual([[2, 1, 2]]);

        await queue.enqueue(3);
        expect(batches).toEqual([[2, 1, 2], [3]]);
    });

    test("holds reentrant and later enqueues until active cleanup finishes", async () => {
        const started = Promise.withResolvers<void>();
        const finish = Promise.withResolvers<void>();
        const calls: string[] = [];
        const queue = new DeferredBatch<number>(async (items) => {
            calls.push(`start ${items}`);
            if (items.includes(1)) {
                queue.enqueue(2);
                started.resolve();
                await finish.promise;
            }
            calls.push(`end ${items}`);
        });
        const first = queue.enqueue(1);
        await started.promise;

        const next = queue.enqueue(3);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        expect(calls).toEqual(["start 1"]);

        finish.resolve();
        await Promise.all([first, next]);

        expect(calls).toEqual(["start 1", "end 1", "start 2,3", "end 2,3"]);
    });

    test("rejects a failed batch and continues with the waiting batch", async () => {
        const failure = new Error("cleanup failed");
        const started = Promise.withResolvers<void>();
        const finish = Promise.withResolvers<void>();
        const batches: string[][] = [];
        const queue = new DeferredBatch<string>((items) => {
            batches.push([...items]);
            if (items.includes("async failure")) {
                started.resolve();
                return finish.promise;
            }
            if (items.includes("sync failure")) throw failure;
        });

        const first = queue.enqueue("async failure");
        const second = queue.enqueue("same batch");
        await started.promise;

        const next = queue.enqueue("next");

        finish.reject(failure);
        expect(first).rejects.toBe(failure);
        expect(second).rejects.toBe(failure);

        await next;
        expect(queue.enqueue("sync failure")).rejects.toBe(failure);
        await queue.enqueue("last");
        expect(batches).toEqual([["async failure", "same batch"], ["next"], ["sync failure"], ["last"]]);
    });
});
