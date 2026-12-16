import {describe, expect, mock, test} from "bun:test";

import {
    dispose,
    isAnyDisposable,
    isAsyncDisposable,
    isDisposable,
    toAsyncDisposable,
    toDisposable,
    withDisposable,
    withDisposablePending,
} from "./disposable.mts";

describe("disposable", () => {
    test("guards recognize disposable objects and functions", () => {
        const cleanup = mock();
        const callable = () => 5;

        expect(callable).toBe(withDisposable(callable, cleanup));
        expect(isDisposable(callable)).toBeTrue();
        expect(callable()).toBe(5);
        expect(isAsyncDisposable(toAsyncDisposable(cleanup))).toBeTrue();
        expect(isAsyncDisposable(callable)).toBeFalse();
        expect(isDisposable(null)).toBeFalse();
    });

    test("isAnyDisposable accepts either cleanup method", () => {
        expect(isAnyDisposable(toDisposable(mock()))).toBeTrue();
        expect(isAnyDisposable(toAsyncDisposable(mock()))).toBeTrue();
        expect(isAnyDisposable({})).toBeFalse();
    });

    test("withDisposable uses a single function as its own cleanup", () => {
        const cleanup = mock(() => 42);

        {
            using callable = withDisposable(cleanup);
            expect(callable).toBe(cleanup);
            expect(cleanup).not.toHaveBeenCalled();
        }

        expect(cleanup).toHaveBeenCalledTimes(1);
    });

    test("dispose awaits async cleanup in preference to sync cleanup", async () => {
        const syncCleanup = mock();
        const released = mock();
        const resource = {
            ...toDisposable(syncCleanup),
            ...toAsyncDisposable(async function (this: unknown) {
                await Promise.resolve();
                released(this);
            }),
        };

        await dispose(resource);
        expect(released).toHaveBeenCalledWith(resource);
        expect(syncCleanup).not.toHaveBeenCalled();

        await dispose(42);
    });

    test("a disposable promise retains its value and cleanup receiver", async () => {
        const released = mock();
        const pending = withDisposablePending(5, function (this: unknown) {
            released(this);
        });

        expect(await pending).toBe(5);

        await dispose(pending);
        expect(released).toHaveBeenCalledWith(pending);
    });
});
