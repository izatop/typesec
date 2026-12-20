import {expect, mock, test} from "bun:test";

import {Dispatcher} from "../../Dispatcher.mjs";

type Events = {value: [number]};

test("using closes subscriptions and releases resources in reverse order", () => {
    const events = new Dispatcher<Events>();
    const log: string[] = [];
    const resource = {[Symbol.dispose]: () => log.push("release")};

    {
        using stack: DisposableStack = events;
        events.once("value", (value) => void log.push(String(value))).fire("value", 1);
        events.on("value", (value) => void log.push(String(value)));

        expect(stack.use(resource)).toBe(resource);
        expect(stack.adopt(2, (value) => log.push(String(value)))).toBe(2);

        stack.defer(() => {
            events.fire("value", 3);
            log.push("defer");
        });
    }

    expect(events.disposed).toBeTrue();
    expect(log).toEqual(["1", "defer", "2", "release"]);

    events.dispose();
    expect(log).toEqual(["1", "defer", "2", "release"]);
});

test("move closes subscriptions and transfers cleanup to the returned stack", () => {
    const events = new Dispatcher<Events>();
    const release = mock();
    const listener = mock();

    events.on("value", listener).defer(release);

    const stack = events.move();
    events.dispose();
    events.fire("value", 1);

    expect(events.disposed).toBeTrue();
    expect(listener).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
    expect(() => events.on("value", listener)).toThrow("dispatcher has been disposed");
    expect(() => events.defer(release)).toThrow();

    stack.dispose();
    expect(release).toHaveBeenCalledTimes(1);
});

test("a cleanup error leaves the dispatcher closed", () => {
    const events = new Dispatcher<Events>();
    const listener = mock();
    const failure = new Error("cleanup failed");

    events.on("value", listener).defer(() => {
        throw failure;
    });

    expect(() => events.dispose()).toThrow(failure);
    events.fire("value", 1);
    events.dispose();

    expect(events.disposed).toBeTrue();
    expect(listener).not.toHaveBeenCalled();
});
