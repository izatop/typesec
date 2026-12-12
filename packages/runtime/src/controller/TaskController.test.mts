import {describe, expect, it, mock} from "bun:test";

import {AssertionException} from "@typesec/the";

import {use} from "../runtime.mts";
import {TestController} from "../test/TestController.mts";
import {TaskController} from "./TaskController.mts";

describe("TaskController", () => {
    it("freezes stack coordinates and labels at creation", async () => {
        await using root = new TestController();
        await using child = root.spawn("Report");
        await using unnamed = root.spawn();

        expect(Object.isFrozen(root.stack)).toBeTrue();
        expect(Reflect.set(child.stack, "level", 4)).toBeFalse();
        expect(Reflect.set(child.stack, "serial", 2)).toBeFalse();
        expect(Reflect.set(child.stack, "label", "Changed")).toBeFalse();
        expect(Reflect.set(unnamed.stack, "label", "Added")).toBeFalse();
        expect(child.stack).toEqual({level: 1, serial: 0, label: "Report"});
    });

    it("numbers siblings until the last child leaves and counts only direct children", async () => {
        await using root = new TestController();
        expect(root.stack).toEqual({level: 0, serial: 0, label: "Runtime"});

        {
            await using first = root.spawn();
            await using nested = first.spawn();
            expect(first.stack).toEqual({level: 1, serial: 0});
            expect(nested.stack).toEqual({level: 2, serial: 0});
            expect(root.size).toBe(1);
            expect(first.size).toBe(1);

            {
                await using second = root.spawn();
                expect(second.stack).toEqual({level: 1, serial: 1});
                expect(root.size).toBe(2);
            }

            await using third = root.spawn();
            expect(third.stack).toEqual({level: 1, serial: 2});
        }

        expect(root.size).toBe(0);
        await using next = root.spawn();
        expect(next.stack).toEqual({level: 1, serial: 0});
    });

    it("restores the surrounding context after an explicit context rejects", async () => {
        await using root = new TestController();
        await using child = root.spawn();
        const previous = use();
        const failure = new Error("Context failed");

        root.with(() => {
            expect(use()).toBe(root);
            const pending = root.with(async () => {
                await Promise.resolve();
                expect(use()).toBe(child);
                throw failure;
            }, child);

            expect(pending).rejects.toBe(failure);
            expect(use()).toBe(root);
        });

        expect(use()).toBe(previous);
    });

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

    it("runs child cleanup and propagates the original task error", async () => {
        await using root = new TestController();
        const failure = new Error("Task failed");
        const cleanup = mock(() => undefined);

        const pending = root.run(async () => {
            use().defer(cleanup);
            throw failure;
        });

        expect(pending).rejects.toBe(failure);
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

        expect(pending).rejects.toBe(failure);
        expect(root.size).toBe(0);
    });

    it("rejects work on a disposed controller without aborting its signal", async () => {
        await using root = new TestController();
        const child = root.spawn();
        await child.disposeAsync();
        const task = mock(() => null);

        expect(child.signal.aborted).toBeFalse();
        expect(child.run(task)).rejects.toBeInstanceOf(AssertionException);
        expect(task).not.toHaveBeenCalled();
        expect(child.size).toBe(0);
    });

    it("tracks a running child until disposal and identifies the self-parented root", async () => {
        await using root = new TestController();
        expect(root.hasParent()).toBeTrue();

        await root.run(() => {
            expect(use().hasParent()).toBeFalse();
            expect(root.size).toBe(1);
            return null;
        });

        expect(root.size).toBe(0);
    });

    it("interrupts pending waits and rejects new tasks after abort", async () => {
        await using root = new TestController();
        await using child = root.spawn();
        const reason = new Error("Cancelled");
        const pending = child.wait(60_000);
        child.abort(reason);

        expect(child.signal.reason).toBe(reason);
        expect(pending).rejects.toMatchObject({name: "AbortError"});
        expect(child.run(() => undefined)).rejects.toBe(reason);
    });
});

describe("TaskController error paths", () => {
    it("keeps the deepest path once across nested tasks and overlapping siblings", async () => {
        await using root = new TestController();
        const failure = new Error("PDF failed");
        const stack = failure.stack;

        await using report = root.spawn("Report");
        await using first = report.spawn("Report Query 0");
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

        expect(pending).rejects.toBe(failure);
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

    it("tracks frozen objects and leaves non-weak reasons unchanged", async () => {
        await using root = new TestController();
        const reason = Object.freeze({code: 42});
        expect(TaskController.getPath(reason)).toBeUndefined();
        expect(root.run(() => Promise.reject(reason))).rejects.toBe(reason);
        expect(TaskController.getPath(reason)).toBe("Runtime [0, 0] -> [1, 0]");

        for (const value of ["failed", null, Symbol.for("failed")]) {
            expect(root.run(() => Promise.reject(value))).rejects.toBe(value);
            expect(TaskController.getPath(value)).toBeUndefined();
        }
    });
});
