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
