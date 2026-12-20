import {expect} from "bun:test";

// Bun's Symbol.dispose is non-configurable. Replace Symbol only in this process.
const descriptors = Object.getOwnPropertyDescriptors(Symbol);
Reflect.deleteProperty(descriptors, "dispose");
globalThis.Symbol = Object.defineProperties(Symbol.bind(null), descriptors);
Reflect.deleteProperty(globalThis, "DisposableStack");
Reflect.deleteProperty(Map.prototype, "getOrInsertComputed");

expect(typeof DisposableStack).toBe("undefined");
expect(Symbol.dispose).toBeUndefined();
expect(Map.prototype.getOrInsertComputed).toBeUndefined();

// Import through Ref first, as in an application that never constructs a Dispatcher.
const {Ref} = await import("../../../async.mjs");
const {Dispatcher} = await import("../../../dispatcher.mjs");
const {withDisposable} = await import("../../../disposable.mjs");

const ref = new Ref(() => 42);
expect(ref.ensure()).toBe(42);
ref.dispose();

const events = new Dispatcher<{value: [number]}>();
const seen: number[] = [];
const record = (value: number) => void seen.push(value);

expect(events.disposed).toBeFalse();
expect("undefined" in events).toBeFalse();
expect(record).toBe(withDisposable(record));
expect("undefined" in record).toBeFalse();

const unsubscribe = events.listen("value", record);
events.once("value", (value) => {
    if (value === 1) events.fire("value", 2);
    seen.push(-value);
});

events.fire("value", 1);
expect(seen).toEqual([1, 2, -1]);
expect("undefined" in unsubscribe).toBeFalse();

unsubscribe();
events.fire("value", 3);
expect(seen).toEqual([1, 2, -1]);

events.on("value", record);
events.dispose();
events.dispose();
events.fire("value", 4);

expect(seen).toEqual([1, 2, -1]);
expect(events.disposed).toBeTrue();
expect(() => events.listen("value", record)).toThrow("dispatcher has been disposed");
expect(() => events.on("value", record)).toThrow("dispatcher has been disposed");
expect(() => events.once("value", record)).toThrow("dispatcher has been disposed");
