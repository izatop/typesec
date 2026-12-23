import {describe, expect, it, mock} from "bun:test";

import {AssertionException} from "@typesec/the";

import {TaskController} from "../../controller/TaskController.mts";
import {use} from "../../runtime.mts";
import {TestController} from "../TestController.mts";

describe("TaskController disposal", () => {
    it("passes arguments and awaits result disposal before cleaning up the child", async () => {
        await using root = new TestController();
        const order: string[] = [];
        const resource = {
            async [Symbol.asyncDispose]() {
                await Promise.resolve();
                order.push("result");
            },
        };

        const result = await root.run(
            (label: string, id: number) => {
                use().defer(() => void order.push(label + id));
                return resource;
            },
            "child",
            1,
        );

        expect(result).toBe(resource);
        expect(order).toEqual(["result", "child1"]);
        expect(root.size).toBe(0);
    });

    it("runs child cleanup and propagates the original task error", async () => {
        await using root = new TestController();
        const failure = new Error("Task failed");
        const cleanup = mock(() => undefined);

        const pending = root.run(async () => {
            use().defer(cleanup);
            throw failure;
        });

        await expect(pending).rejects.toBe(failure);
        expect(cleanup).toHaveBeenCalledTimes(1);
        expect(root.size).toBe(0);
        expect(TaskController.getPath(failure)).toBe("Runtime [0, 0] -> [1, 0]");
    });

    it("removes the child even when the returned resource fails to dispose", async () => {
        await using root = new TestController();
        const failure = new Error("Disposal failed");
        const pending = root.run(() => ({
            [Symbol.dispose]() {
                throw failure;
            },
        }));

        await expect(pending).rejects.toBe(failure);
        expect(root.size).toBe(0);
    });

    it("rejects work on a disposed controller without aborting its signal", async () => {
        await using root = new TestController();
        const child = root.spawn();
        await child.disposeAsync();
        const task = mock(() => null);

        expect(child.signal.aborted).toBeFalse();
        await expect(child.run(task)).rejects.toBeInstanceOf(AssertionException);
        expect(task).not.toHaveBeenCalled();
        expect(child.size).toBe(0);
    });
});
