import {expect, mock, test} from "bun:test";
import {setImmediate} from "node:timers/promises";

import {Cancellable} from "../async.mts";

test("abort cancels queued callbacks and emits abort", async () => {
    using scheduler = new Cancellable();
    const run = mock();
    const abort = mock();
    scheduler.on("abort", abort);
    expect(scheduler.setImmediate(run).setImmediate(run)).toBe(scheduler);
    scheduler.abort();
    await setImmediate();
    expect(run).not.toHaveBeenCalled();
    expect(abort).toHaveBeenCalledTimes(1);
});

test("an immediate callback failure is delivered to error listeners", async () => {
    using scheduler = new Cancellable();
    const error = new Error("callback failed");
    const seen = Promise.withResolvers<unknown>();
    scheduler.once("error", seen.resolve);
    scheduler.setImmediate(() => {
        throw error;
    });
    expect(await seen.promise).toBe(error);
});
