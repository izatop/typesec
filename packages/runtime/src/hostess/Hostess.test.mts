import {describe, expect, jest, mock, spyOn, test} from "bun:test";

import {ApplicationException} from "@typesec/the";

import {RuntimeController} from "../controller/RuntimeController.mts";

const runtime = RuntimeController.use();

async function freshHostess(): Promise<typeof import("./Hostess.mjs").Hostess> {
    // Each module instance owns a singleton and a termination queue.
    const {Hostess} = await import(`./Hostess.mts?test=${crypto.randomUUID()}`);

    return Hostess;
}

describe("Hostess", () => {
    test("announces each generation before releasing the queued controllers as a batch", async () => {
        const Hostess = await freshHostess();
        const store = Hostess.use();

        expect(Hostess.use()).toBe(store);
        expect(store.serial).toBe(0);
        expect(store.runtime).toBe(runtime);

        const events: unknown[] = [];
        const released = Promise.withResolvers<void>();

        store.on("termination.enqueue", (old) => void events.push(["enqueue", old]));
        store.on("serial.next", (serial) => void events.push(["next", serial, store.serial]));
        store.on("termination.terminate", (size) => void events.push(["terminate", size]));
        store.on("termination.release", (errors) => {
            events.push(["release", errors]);
            released.resolve();
        });

        using release = spyOn(runtime.getHost(), "release").mockResolvedValue(undefined);
        using close = spyOn(runtime.getHost(), "close").mockResolvedValue(undefined);

        await Hostess.increment();
        await Hostess.increment();

        const announcements = [
            ["enqueue", runtime.getHost()],
            ["next", 1, 1],
            ["enqueue", runtime.getHost()],
            ["next", 2, 2],
        ];
        expect(events).toEqual(announcements);
        expect(release).not.toHaveBeenCalled();

        await released.promise;

        expect(events).toEqual([...announcements, ["terminate", 2], ["release", []]]);
        expect(release).toHaveBeenCalledTimes(2);
        expect(close).not.toHaveBeenCalled();
    });

    test("keeps one release timer for three consecutive generation changes", async () => {
        const Hostess = await freshHostess();
        const released = Promise.withResolvers<void>();
        const terminate = mock();
        Hostess.use().on("termination.terminate", terminate);
        Hostess.use().once("termination.release", () => released.resolve());
        using release = spyOn(runtime.getHost(), "release").mockResolvedValue(undefined);

        jest.useFakeTimers();
        try {
            await Hostess.increment();
            await Hostess.increment();
            await Hostess.increment();

            expect(jest.getTimerCount()).toBe(1);
            expect(release).not.toHaveBeenCalled();

            jest.advanceTimersByTime(1);
            await released.promise;

            expect(terminate.mock.calls).toEqual([[3]]);
            expect(release).toHaveBeenCalledTimes(3);
            expect(jest.getTimerCount()).toBe(0);
        } finally {
            jest.useRealTimers();
        }
    });

    test("queues a generation change during release for a separate batch", async () => {
        const Hostess = await freshHostess();
        const started = Promise.withResolvers<void>();
        const finish = Promise.withResolvers<void>();
        const completed = Promise.withResolvers<void>();

        const events: string[] = [];
        Hostess.use().on("termination.terminate", (size) => void events.push(`start ${size}`));
        Hostess.use().on("termination.release", () => {
            events.push("end");
            if (events.length === 4) completed.resolve();
        });

        using release = spyOn(runtime.getHost(), "release")
            .mockResolvedValue(undefined)
            .mockImplementationOnce(() => {
                started.resolve();
                return finish.promise;
            });

        await Hostess.increment();
        await started.promise;

        await Hostess.increment();
        expect(Hostess.use().serial).toBe(2);

        finish.resolve();
        await completed.promise;

        expect(events).toEqual(["start 1", "end", "start 1", "end"]);
        expect(release).toHaveBeenCalledTimes(2);
    });

    test("waits for the entire batch and closes the host with the release failure", async () => {
        const Hostess = await freshHostess();
        const failure = new Error("release failed");
        const pending = Promise.withResolvers<void>();
        const started = Promise.withResolvers<void>();
        const closed = Promise.withResolvers<void>();

        using release = spyOn(runtime.getHost(), "release")
            .mockRejectedValueOnce(failure)
            .mockImplementationOnce(() => {
                started.resolve();
                return pending.promise;
            });
        using close = spyOn(runtime.getHost(), "close").mockImplementation(async () => closed.resolve());

        const report = mock();
        Hostess.use().on("termination.release", report);

        await Hostess.increment();
        await Hostess.increment();
        await started.promise;

        expect(release).toHaveBeenCalledTimes(2);
        expect(report).not.toHaveBeenCalled();
        expect(close).not.toHaveBeenCalled();

        pending.resolve();
        await closed.promise;

        expect(report.mock.calls).toEqual([[[failure]]]);
        expect(close).toHaveBeenCalledTimes(1);

        const [code, reason] = close.mock.calls[0]!;
        expect(code).toBe(1);
        expect(reason).toBeInstanceOf(ApplicationException);
        expect(reason).toMatchObject({cause: failure, message: "Failed to release 1 of 2 queued runtimes"});
    });

    test("closes the host when a release misses the five-second deadline", async () => {
        const Hostess = await freshHostess();
        const pending = Promise.withResolvers<void>();
        const closed = Promise.withResolvers<void>();

        using release = spyOn(runtime.getHost(), "release").mockReturnValue(pending.promise);
        using close = spyOn(runtime.getHost(), "close").mockImplementation(async () => closed.resolve());

        jest.useFakeTimers();

        try {
            await Hostess.increment();
            jest.advanceTimersToNextTimer();
            expect(release).toHaveBeenCalledTimes(1);

            jest.advanceTimersByTime(4999);
            expect(close).not.toHaveBeenCalled();

            jest.advanceTimersByTime(1);
            await closed.promise;

            expect(close).toHaveBeenCalledTimes(1);
            expect(close.mock.calls[0]).toEqual([1, new ApplicationException("Timeout exceeded")]);
        } finally {
            pending.resolve();
            jest.useRealTimers();
        }
    });
});
