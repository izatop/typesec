import {describe, expect, it, mock, spyOn} from "bun:test";

import {TestController} from "../test/TestController.mts";
import {Heartbeat} from "./Heartbeat.mts";

describe("Heartbeat.watch", () => {
    it("keeps watches pending until disposal and resolves each with its own value", async () => {
        await using controller = new TestController();
        const heartbeat = new Heartbeat(controller);
        const value = {id: 1};
        const empty = heartbeat.watch();
        const watch = heartbeat.watch(value);
        const settled = mock(() => undefined);
        void empty.then(settled);
        void watch.then(settled);

        await Promise.resolve();
        expect(settled).not.toHaveBeenCalled();

        heartbeat.dispose();
        expect(await empty).toBeUndefined();
        expect(await watch).toBe(value);
        expect(() => heartbeat.watch()).toThrow(ReferenceError);
    });

    it("resolves the detached watch and leaves the other watch pending", async () => {
        await using controller = new TestController();
        const heartbeat = new Heartbeat(controller);
        const detached = heartbeat.watch("first");
        const pending = heartbeat.watch("second");
        const settled = mock(() => undefined);
        void pending.then(settled);

        detached.detach();
        expect(await detached).toBe("first");
        expect(settled).not.toHaveBeenCalled();
        expect(heartbeat.disposed).toBeFalse();

        heartbeat.dispose();
        expect(await pending).toBe("second");
    });

    it("rejects only the selected watch with the original reason", async () => {
        await using controller = new TestController();
        const heartbeat = new Heartbeat(controller);
        const failed = heartbeat.watch();
        const pending = heartbeat.watch(42);
        const reason = new Error("Cancelled");

        failed.reject(reason);
        await expect(failed).rejects.toBe(reason);
        expect(heartbeat.disposed).toBeFalse();

        heartbeat.dispose();
        expect(await pending).toBe(42);
    });
});

describe("Heartbeat disposal", () => {
    it("disposes all active heartbeats belonging to the closing controller only", async () => {
        await using controller = new TestController();
        await using other = new TestController();
        const first = new Heartbeat(controller);
        const second = new Heartbeat(controller);
        const independent = new Heartbeat(other);
        const watch = second.watch("done");

        await controller.disposeAsync();

        expect(first.disposed).toBeTrue();
        expect(second.disposed).toBeTrue();
        expect(await watch).toBe("done");
        expect(independent.disposed).toBeFalse();
    });

    it("removes a manually disposed heartbeat from controller cleanup", async () => {
        await using controller = new TestController();
        const heartbeat = new Heartbeat(controller);
        heartbeat.dispose();
        using dispose = spyOn(heartbeat, "dispose");
        const next = new Heartbeat(controller);

        await controller.disposeAsync();

        expect(dispose).not.toHaveBeenCalled();
        expect(next.disposed).toBeTrue();
    });
});

describe("Heartbeat abort", () => {
    it("resolves the watches of a task and its children when the task is aborted", async () => {
        await using controller = new TestController();
        await using other = new TestController();
        const own = new Heartbeat(controller).watch("own");
        const nested = new Heartbeat(controller.spawn()).watch("nested");
        const independent = new Heartbeat(other);

        controller.abort("Shutdown");

        expect(await Promise.all([own, nested])).toEqual(["own", "nested"]);
        expect(controller.disposed).toBeFalse();
        expect(independent.disposed).toBeFalse();
    });

    it("resolves a new watch at once after the abort", async () => {
        await using controller = new TestController();
        const previous = new Heartbeat(controller);

        controller.abort("Shutdown");

        expect(await previous.watch(1)).toBe(1);
        expect(await new Heartbeat(controller).watch(2)).toBe(2);
    });

    it("removes its abort listener on disposal", async () => {
        await using controller = new TestController();
        using remove = spyOn(controller.signal, "removeEventListener");

        new Heartbeat(controller).dispose();

        expect(remove).toHaveBeenCalledTimes(1);
    });
});

describe("Heartbeat in a chain of tasks", () => {
    it.each(["abort", "disposeAsync"] as const)("resolves the watches of all descendants after %s", async (method) => {
        await using root = new TestController();
        const child = root.spawn();
        const nested = child.spawn();
        const deepest = nested.spawn();
        const watches = [child, nested, deepest].map((task, level) => task.heartbeat().watch(level));

        await root[method]();

        expect(await Promise.all(watches)).toEqual([0, 1, 2]);
    });

    it.each(["abort", "disposeAsync"] as const)(
        "keeps the watches of the parent and the sibling after %s of a task",
        async (method) => {
            await using root = new TestController();
            const child = root.spawn();
            const parent = root.heartbeat();
            const sibling = root.spawn().spawn().heartbeat();
            const nested = child.spawn().heartbeat();

            await child[method]();

            expect(nested.disposed).toBeTrue();
            expect(parent.disposed).toBeFalse();
            expect(sibling.disposed).toBeFalse();
        },
    );
});
