import {describe, expect, it, mock} from "bun:test";

import {AbortException, ApplicationException, ShutdownException} from "@typesec/the/errors";

import {use} from "../../runtime.mts";
import {TestController} from "../TestController.mts";

describe("TaskController abort", () => {
    it("interrupts pending waits and rejects new tasks after abort", async () => {
        await using root = new TestController();
        await using child = root.spawn();
        const reason = new ApplicationException("Cancelled");
        const pending = child.wait(60_000);
        child.abort(reason);

        expect(child.signal.reason).toBe(reason);
        await expect(pending).rejects.toMatchObject({name: "AbortError"});
        await expect(child.run(() => undefined)).rejects.toBe(reason);
    });

    it("passes an abort of the runtime to all live descendants", async () => {
        await using root = new TestController();
        const child = root.spawn();
        const sibling = root.spawn();
        const nested = child.spawn();
        const reason = new ShutdownException("SIGTERM");

        root.abort(reason);

        for (const task of [child, sibling, nested]) {
            expect(task.signal.aborted).toBeTrue();
            expect(task.signal.reason).toBe(reason);
        }
    });

    it("interrupts a wait of a nested task and notifies its listeners once", async () => {
        await using root = new TestController();
        const nested = root.spawn().spawn();
        const onAbort = mock();
        const pending = nested.with(() => use().wait(60_000));

        nested.signal.addEventListener("abort", onAbort);
        root.abort("Shutdown");
        root.abort("Repeated");

        await expect(pending).rejects.toMatchObject({name: "AbortError"});
        expect(onAbort).toHaveBeenCalledTimes(1);
        expect(nested.signal.reason).toMatchObject({message: "Shutdown"});
    });

    it("rejects a new child with the abort reason", async () => {
        await using root = new TestController();
        const reason = new ShutdownException("SIGTERM");

        root.abort(reason);

        expect(() => root.spawn()).toThrow(reason);
        expect(root.size).toBe(0);
    });

    it("rejects a new child after disposal", async () => {
        const root = new TestController();

        await root.disposeAsync();

        expect(() => root.spawn()).toThrow("has been disposed");
    });

    it("wraps a string once and shares the exception with all descendants", async () => {
        await using root = new TestController();
        const child = root.spawn();
        const nested = child.spawn();

        root.abort("Cancelled by the user");

        expect(root.signal.reason).toBeInstanceOf(AbortException);
        expect(root.signal.reason.message).toBe("Cancelled by the user");
        expect(child.signal.reason).toBe(root.signal.reason);
        expect(nested.signal.reason).toBe(root.signal.reason);
    });

    it("uses an AbortException if the caller gives no reason", async () => {
        await using root = new TestController();

        root.abort();

        expect(root.signal.reason).toBeInstanceOf(AbortException);
    });

    it("does not pass an abort of a child to its parent and siblings", async () => {
        await using root = new TestController();
        const child = root.spawn();
        const sibling = root.spawn();

        child.abort("Cancelled");

        expect(child.signal.aborted).toBeTrue();
        expect(root.signal.aborted).toBeFalse();
        expect(sibling.signal.aborted).toBeFalse();
    });

    it("keeps the first reason of a child that was aborted before the runtime", async () => {
        await using root = new TestController();
        const child = root.spawn();
        const reason = new ApplicationException("Cancelled");

        child.abort(reason);
        root.abort("Shutdown");

        expect(child.signal.reason).toBe(reason);
    });

    it("leaves live children to finish their work after the abort", async () => {
        await using root = new TestController();
        const child = root.spawn();
        const cleanup = mock();

        child.defer(cleanup);
        root.abort("Shutdown");

        expect(child.disposed).toBeFalse();
        expect(cleanup).not.toHaveBeenCalled();
    });
});
