import {describe, expect, mock, test} from "bun:test";

import {Dispatcher} from "../dispatcher.mts";

type Events = {value: [number]; done: []};

describe("Dispatcher", () => {
    test("listen receives values until unsubscribed and once receives only the first value", () => {
        using events = new Dispatcher<Events>();
        const listener = mock();
        const once = mock();
        const unsubscribe = events.listen("value", listener);

        events.once("value", once);

        events.fire("value", 1);
        events.fire("value", 2);
        unsubscribe();
        events.fire("value", 3);

        expect(listener.mock.calls).toEqual([[1], [2]]);
        expect(once.mock.calls).toEqual([[1]]);
    });

    describe("once", () => {
        test("removes the listener before a nested emission", () => {
            using events = new Dispatcher<Events>();
            const values: number[] = [];
            events.once("value", (value) => {
                values.push(value);
                if (value === 1) events.fire("value", 2);
            });

            events.fire("value", 1);

            expect(values).toEqual([1]);
        });

        test("off cancels a pending subscription by the original listener", () => {
            using events = new Dispatcher<Events>();
            const listener = mock();
            const other = mock();

            events.once("done", listener).once("done", other);
            events.off("done", listener);
            events.fire("done");

            expect(listener).not.toHaveBeenCalled();
            expect(other).toHaveBeenCalledTimes(1);
        });

        test("a listener registered with on after off stays subscribed", () => {
            using events = new Dispatcher<Events>();
            const listener = mock();

            events.once("value", listener).off("value", listener);
            events.on("value", listener);
            events.fire("value", 1);
            events.fire("value", 2);

            expect(listener.mock.calls).toEqual([[1], [2]]);
        });

        test("the same listener runs once per event", () => {
            using events = new Dispatcher<Events>();
            const listener = mock();

            events.once("value", listener).once("done", listener);
            events.fire("value", 1);
            events.fire("value", 2);
            events.fire("done");
            events.fire("done");

            expect(listener.mock.calls).toEqual([[1], []]);
        });

        test("removes a listener even when it throws", () => {
            using events = new Dispatcher<Events>();
            const failure = new Error("listener failed");
            const listener = mock(() => {
                throw failure;
            });

            events.once("done", listener);
            expect(() => events.fire("done")).toThrow(failure);
            events.fire("done");

            expect(listener).toHaveBeenCalledTimes(1);
        });
    });

    test("off removes one listener, one event or all events", () => {
        using events = new Dispatcher<Events>();
        const first = mock();
        const second = mock();
        const done = mock();
        events.on("value", first).on("value", second).on("done", done);

        events.off("value", first).fire("value", 1);
        events.off("value").fire("value", 2);
        events.fire("done");
        events.off().fire("done");

        expect(first).not.toHaveBeenCalled();
        expect(second.mock.calls).toEqual([[1]]);
        expect(done).toHaveBeenCalledTimes(1);
    });

    test("disposing clears subscriptions and closes registration", () => {
        const events = new Dispatcher<Events>();
        const listener = mock();
        {
            using scope = events;

            events.on("done", listener);
        }
        events.fire("done");

        expect(listener).not.toHaveBeenCalled();
        expect(() => events.listen("done", listener)).toThrow("dispatcher has been disposed");
    });
});
