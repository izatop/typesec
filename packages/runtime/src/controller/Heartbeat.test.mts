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
