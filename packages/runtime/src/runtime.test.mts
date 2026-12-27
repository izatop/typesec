import {describe, expect, it, mock, spyOn} from "bun:test";

import {RuntimeController} from "./controller/RuntimeController.mjs";
import {heartbeat, main, runtime, signal, use, watch} from "./runtime.mts";
import {getNodeEnv} from "./schema.mts";

describe("runtime", () => {
    it("returns the shared root controller outside a task", () => {
        expect(runtime()).toBe(RuntimeController.use());
        expect(use()).toBe(runtime());
    });

    it("uses the active task signal and settles watches on abort before the disposal", async () => {
        await using child = runtime().spawn();
        const group = await child.with(() => heartbeat());
        const {closed} = await child.with(() => ({closed: watch()}));
        const settled = mock(() => undefined);
        void closed.then(settled);

        expect(signal()).toBe(runtime().signal);
        expect(await child.with(() => signal())).toBe(child.signal);

        await Promise.resolve();
        expect(group.disposed).toBeFalse();
        expect(settled).not.toHaveBeenCalled();

        child.abort();
        await closed;
        expect(group.disposed).toBeTrue();
        expect(settled).toHaveBeenCalledTimes(1);
        expect(child.disposed).toBeFalse();
    });

    it("binds explicit watches and controller heartbeats to the selected child", async () => {
        await using child = runtime().spawn();
        const group = child.heartbeat();
        const other = heartbeat(child);
        const result = group.watch(42);
        const closed = watch(child);

        other.dispose();
        expect(group.disposed).toBeFalse();

        await child.disposeAsync();
        expect(await result).toBe(42);
        expect(await closed).toBeUndefined();
    });

    it("disposes the main task and keeps the test runtime open", async () => {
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

    it("closes the host with exit code 1 and the main task failure as the cause", async () => {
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
