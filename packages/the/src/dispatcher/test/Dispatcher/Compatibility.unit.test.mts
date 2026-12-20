import {expect, mock, test} from "bun:test";

import {Dispatcher} from "../../Dispatcher.mjs";

test("Dispatcher imports and works without DisposableStack, Symbol.dispose or Map.prototype.getOrInsertComputed", () => {
    const child = Bun.spawnSync({
        cmd: [process.execPath, import.meta.dir + "/Compatibility.fixture.mts"],
        stdout: "pipe",
        stderr: "pipe",
    });

    expect(child.stderr.toString()).toBe("");
    expect(child.exitCode).toBe(0);
});

test("listen accepts an external stack and using unsubscribes at scope exit", () => {
    using events = new Dispatcher<{value: [number]}>();
    using stack = new DisposableStack();
    const seen: number[] = [];

    stack.defer(() => seen.push(0));

    {
        using _subscription = events.listen("value", (value) => void seen.push(value), stack);
        events.fire("value", 1);
        events.fire("value", 2);
    }

    events.fire("value", 3);

    expect(seen).toEqual([0, 1, 2]);
});

test("disposing during an event removes the remaining listeners", () => {
    const events = new Dispatcher<{done: []}>();
    const listener = mock();

    events.on("done", () => events.dispose()).once("done", listener);
    events.fire("done");
    events[Symbol.dispose]();

    expect(events.disposed).toBeTrue();
    expect(listener).not.toHaveBeenCalled();
});
