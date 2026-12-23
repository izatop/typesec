import {describe, expect, it} from "bun:test";

import {TestController} from "../TestController.mts";

describe("TaskController abort", () => {
    it("interrupts pending waits and rejects new tasks after abort", async () => {
        await using root = new TestController();
        await using child = root.spawn();
        const reason = new Error("Cancelled");
        const pending = child.wait(60_000);
        child.abort(reason);

        expect(child.signal.reason).toBe(reason);
        await expect(pending).rejects.toMatchObject({name: "AbortError"});
        await expect(child.run(() => undefined)).rejects.toBe(reason);
    });
});
