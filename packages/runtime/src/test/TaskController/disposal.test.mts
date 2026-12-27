import {describe, expect, it, mock} from "bun:test";

import {AssertionException} from "@typesec/the";

import {TaskController} from "../../controller/TaskController.mts";
import {use, watch} from "../../runtime.mts";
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

    it.each(["disposeAsync", Symbol.asyncDispose] as const)(
        "releases live descendants before the resources of their parent with %p",
        async (method) => {
            const root = new TestController();
            const order: string[] = [];
            root.defer(() => void order.push("root"));

            const child = root.spawn();
            child.defer(async () => {
                await new Promise((resolve) => setImmediate(resolve));
                order.push("child");
            });

            const nested = child.spawn();
            nested.defer(() => void order.push("nested"));

            await root[method]();

            expect(order).toEqual(["nested", "child", "root"]);
            expect(child.disposed).toBeTrue();
            expect(nested.disposed).toBeTrue();
            expect(root.size).toBe(0);
        },
    );

    it("settles the watches of a live child when its parent is disposed", async () => {
        const root = new TestController();
        const child = root.spawn();
        const settled = mock();
        void child.with(() => watch()).then(settled);

        await root.disposeAsync();
        await new Promise((resolve) => setImmediate(resolve));

        expect(settled).toHaveBeenCalledTimes(1);
        expect(child.signal.aborted).toBeFalse();
    });

    it("releases the other children and the parent if one child fails, and reports the failure", async () => {
        const root = new TestController();
        const failure = new Error("Cannot close the connection");
        const cleanup = mock(() => undefined);

        root.defer(cleanup);
        root.spawn().defer(cleanup);
        root.spawn().defer(() => {
            throw failure;
        });
        root.spawn().defer(cleanup);

        await expect(root.disposeAsync()).rejects.toBe(failure);
        expect(cleanup).toHaveBeenCalledTimes(3);
        expect(root.size).toBe(0);
    });

    it("rejects a new child while the disposal waits for a live child", async () => {
        const root = new TestController();
        const pending = Promise.withResolvers<void>();
        root.spawn().defer(() => pending.promise);

        const disposal = root.disposeAsync();

        try {
            expect(() => root.spawn()).toThrow(AssertionException);
        } finally {
            pending.resolve();
            await disposal;
        }
    });

    it("disposes of all children at the same time", async () => {
        const root = new TestController();
        const second = Promise.withResolvers<void>();

        // The first child can finish only after the disposal of the second one starts.
        root.spawn().defer(() => second.promise);
        root.spawn().defer(() => second.resolve());

        await root.disposeAsync();

        expect(root.size).toBe(0);
    });

    it("reports the failures of several children together", async () => {
        const root = new TestController();
        const errors = [new Error("first"), new Error("second")];

        for (const error of errors) {
            root.spawn().defer(() => {
                throw error;
            });
        }

        await expect(root.disposeAsync()).rejects.toMatchObject({errors});
    });
});
