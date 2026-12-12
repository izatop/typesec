import {describe, expect, it, spyOn} from "bun:test";

import {RuntimeController} from "./index.mts";
import {main, runtime, use} from "./runtime.mts";
import {getNodeEnv} from "./schema.mts";

describe("runtime", () => {
    it("returns the shared root controller outside a task", () => {
        expect(runtime()).toBe(RuntimeController.use());
        expect(use()).toBe(runtime());
    });

    it("keeps the runtime open after main finishes on the test host", async () => {
        let active = use();
        await main(async () => {
            await Promise.resolve();
            active = use();
            return null;
        });

        expect(active).not.toBe(runtime());
        expect(active.disposed).toBeTrue();

        expect(getNodeEnv()).toBe("test");
        expect(use().disposed).toBeFalse();
    });

    it("closes the host with the task failure as the cause", async () => {
        const failure = new Error("Task failed");
        using close = spyOn(runtime().getHost(), "close").mockResolvedValue(undefined);

        await main(() => {
            throw failure;
        });

        expect(close).toHaveBeenCalledTimes(1);
        expect(close.mock.calls[0]?.[0]).toBe(1);
        expect(close.mock.calls[0]?.[1]).toMatchObject({cause: failure});
    });
});
