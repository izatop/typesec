import {describe, expect, mock, test} from "bun:test";

import {Ref} from "../async.mts";

describe("Ref", () => {
    test("reset starts a fresh factory call only on the next request", () => {
        let calls = 0;
        using ref = new Ref(() => ++calls);
        expect(ref.ensure()).toBe(1);

        ref.reset();
        expect(ref.ref).toEqual({state: "none"});
        expect(calls).toBe(1);
        expect(ref.ensure()).toBe(2);
    });

    test("reset ignores pending results and allows replacement without a factory", async () => {
        using ref = new Ref<Promise<number>>();
        const pending = Promise.withResolvers<number>();
        ref.replace(pending.promise);

        ref.reset();
        pending.resolve(42);
        await pending.promise;
        expect(ref.ref).toEqual({state: "none"});
        expect(() => ref.ensure()).toThrow("No factory provided");

        ref.replace(Promise.resolve(7));
        expect(await ref.ensure()).toBe(7);
    });

    test("Ref lazily caches the factory value and refreshes on update", () => {
        let count = 0;
        using ref = new Ref(() => ++count);

        expect(ref.ref).toEqual({state: "none"});
        expect(ref.persisted).toBeFalse();
        expect(count).toBe(0);
        expect(ref.persist()).toBe(1);
        expect(ref.ensure()).toBe(1);

        ref.update();
        expect(ref.ref).toEqual({state: "persisted", value: 2});

        ref.update({state: "persisted", value: 3});
        expect(ref.ensure()).toBe(3);
        expect(count).toBe(2);
    });

    test("Ref caches a thrown factory error until replaced", () => {
        const error = new Error("factory failed");
        const factory = mock((): number => {
            throw error;
        });
        using ref = new Ref(factory);

        expect(() => ref.ensure()).toThrow(error);
        expect(ref.ref).toEqual({state: "error", error});
        expect(() => ref.ensure()).toThrow(error);
        expect(factory).toHaveBeenCalledTimes(1);

        ref.replace(4);
        expect(ref.ensure()).toBe(4);
    });

    test("Ref shares pending work and retains its settled value or error", async () => {
        const first = Promise.withResolvers<number>();
        using ref = new Ref(() => first.promise);
        const pending = ref.ensure();

        expect(ref.persisted).toBeTrue();
        expect(ref.ensure()).toBe(pending);

        first.resolve(7);
        expect(await pending).toBe(7);
        expect(ref.ensure()).toBe(7);

        const error = new Error("rejected");
        const rejected = Promise.reject(error);

        ref.replace(rejected);
        await expect(rejected).rejects.toBe(error);

        await Promise.resolve(); // Let Ref apply its rejection handler.
        expect(ref.persisted).toBeFalse();
        expect(() => ref.ensure()).toThrow(error);
    });

    test("stale promise settlement cannot overwrite a replacement", async () => {
        const first = Promise.withResolvers<number>();
        const second = Promise.withResolvers<number>();
        using ref = new Ref(() => first.promise);

        ref.ensure();
        ref.replace(second.promise);
        ref.replace(Promise.resolve(9));
        first.resolve(1);
        second.reject(new Error("obsolete"));
        await Promise.allSettled([first.promise, second.promise]);

        expect(ref.ensure()).toBe(9);
    });
});
