import {afterEach, beforeEach, describe, expect, it, jest, type Mock, spyOn} from "bun:test";

import {fn} from "@typesec/the";

import type {RuntimeController} from "../../controller/RuntimeController.mts";
import {use, watch} from "../../runtime.mts";
import {importRuntime} from "../importRuntime.mts";

async function waitForAbort(): Promise<null> {
    await use().wait(60_000);

    return null;
}

describe("RuntimeController shutdown", () => {
    let runtime: typeof RuntimeController;
    let exit: Mock<typeof process.exit>;
    let events: string[];

    beforeEach(async () => {
        runtime = await importRuntime("production");
        events = [];
        runtime.use().defer(() => void events.push("released"));

        jest.useFakeTimers();
        exit = spyOn(process, "exit").mockImplementation(fn.stub());
    });

    afterEach(() => {
        runtime.use().getHost().dispose();
        exit.mockRestore();
        jest.useRealTimers();
    });

    it("lets a nested task finish its work when use().signal aborts", async () => {
        const saved = Promise.withResolvers<void>();
        const finished = runtime.start(async () => {
            await use().run(async () => {
                const aborted = Promise.withResolvers<void>();
                use().signal.addEventListener("abort", () => aborted.resolve(), {once: true});
                events.push("ready");

                await aborted.promise;
                events.push("aborted");
                await saved.promise;
                events.push("stopped");

                return null;
            });

            return null;
        });

        process.emit("SIGTERM", "SIGTERM");
        await Promise.resolve();
        expect(events).toEqual(["ready", "aborted"]);

        saved.resolve();
        await finished;

        expect(events).toEqual(["ready", "aborted", "stopped", "released"]);
        expect(exit).not.toHaveBeenCalled();
    });

    it("does not request an error code if the signal interrupts a wait and the task does not catch the abort", async () => {
        const finished = runtime.start(waitForAbort);

        process.emit("SIGTERM", "SIGTERM");
        await finished;

        expect(events).toEqual(["released"]);
        expect(exit).not.toHaveBeenCalled();
    });

    it("does not request an error code if the task wraps the abort in its own error", async () => {
        const finished = runtime.start(() =>
            waitForAbort().catch((cause) => {
                throw new Error("Import interrupted", {cause});
            }),
        );

        process.emit("SIGTERM", "SIGTERM");
        await finished;

        expect(events).toEqual(["released"]);
        expect(exit).not.toHaveBeenCalled();
    });

    it("releases a task that waits in watch() after the signal", async () => {
        const finished = runtime.start(async () => {
            use().defer(() => void events.push("task released"));
            await watch();
            events.push("stopped");

            return null;
        });

        process.emit("SIGTERM", "SIGTERM");
        await finished;

        expect(events).toEqual(["stopped", "task released", "released"]);
        expect(exit).not.toHaveBeenCalled();
    });

    it("exits with code 1 if the task fails for another reason after the signal", async () => {
        const work = Promise.withResolvers<null>();
        const finished = runtime.start(() => work.promise);

        process.emit("SIGTERM", "SIGTERM");
        work.reject(new Error("Cannot save the state"));
        await finished;

        expect(events).toEqual(["released"]);
        expect(exit.mock.calls).toEqual([[1]]);
    });

    it("exits with code 1 if a task aborts without a signal and does not catch the abort", async () => {
        await runtime.start(async () => {
            use().abort("Cancelled");

            return waitForAbort();
        });

        expect(events).toEqual(["released"]);
        expect(exit.mock.calls).toEqual([[1]]);
    });

    it.each([
        {title: "the default 60 seconds", options: undefined, limit: 60_000},
        {title: "the time from shutdownTimeout", options: {shutdownTimeout: "50s"} as const, limit: 50_000},
    ])("exits with code 1 if the task does not end within $title after the signal", async ({options, limit}) => {
        const work = Promise.withResolvers<null>();
        const finished = runtime.start(() => work.promise, options);

        // The limit starts at the signal, not at the start of the task.
        jest.advanceTimersByTime(limit);
        process.emit("SIGTERM", "SIGTERM");

        jest.advanceTimersByTime(limit - 1);
        expect(exit).not.toHaveBeenCalled();

        jest.advanceTimersByTime(1);
        expect(exit.mock.calls).toEqual([[1]]);
        expect(events).toEqual([]);

        work.resolve(null);
        await finished;
    });

    it("exits with code 2 if the process is still alive five seconds after a shutdown signal and the release", async () => {
        const finished = runtime.start(waitForAbort);

        process.emit("SIGTERM", "SIGTERM");
        await finished;
        expect(events).toEqual(["released"]);

        jest.advanceTimersByTime(4_999);
        expect(exit).not.toHaveBeenCalled();

        jest.advanceTimersByTime(1);
        expect(exit.mock.calls).toEqual([[2]]);
    });
});
