import {describe, expect, expectTypeOf, it} from "bun:test";

import {
    defnify,
    fn,
    fnify,
    invoke,
    is,
    isConstructor,
    isInstance,
    isNullable,
    isNullish,
    isWeakKey,
    when,
} from "../../fn.mjs";
import type {Fn} from "../../type.mjs";

describe("isConstructor", () => {
    it("preserves the class and callback types in separate branches", () => {
        class MyClass {
            constructor(readonly id: number) {}
        }

        function check(value: typeof MyClass | Fn<[], void>) {
            if (isConstructor(value)) {
                expectTypeOf(value).toEqualTypeOf<typeof MyClass>();
                return new value(42).id;
            }

            expectTypeOf(value).toEqualTypeOf<Fn<[], void>>();
            return value();
        }

        expect(check(MyClass)).toBe(42);
        expect(check(() => undefined)).toBeUndefined();
    });

    it("recognizes constructors without invoking them", () => {
        class Example {
            constructor() {
                throw new Error("unexpected call");
            }
        }

        expect(fn.isConstructor).toBe(isConstructor);
        expect(isConstructor(Example.bind(null))).toBeTrue();
        expect(isConstructor(function regular() {})).toBeTrue();
        expect(isConstructor(function* generator() {})).toBeFalse();
        expect(isConstructor(null)).toBeFalse();
    });
});

describe("fn utils", () => {
    it("is(value, type)", () => {
        expect(is("foo", "string")).toBeTrue();
        expect(is(1, "string")).toBeFalse();

        expect(is(1, "number")).toBeTrue();
        expect(is(true, "boolean")).toBeTrue();
        expect(is(BigInt(1), "bigint")).toBeTrue();
        expect(is(Symbol("s"), "symbol")).toBeTrue();
        expect(is(undefined, "undefined")).toBeTrue();

        expect(is({}, "object")).toBeTrue();
        expect(is(null, "object")).toBeTrue();
    });

    it("stub ignores arguments and returns the same value on every call", () => {
        const deny = fn.stub(false);

        expect(deny("read")).toBeFalse();
        expect(deny("write", 1)).toBeFalse();
    });

    it("stub returns undefined for omitted or nullish values", () => {
        expect(fn.stub()()).toBeUndefined();
        expect(fn.stub(null)()).toBeUndefined();
        expect(fn.stub(undefined)()).toBeUndefined();
    });

    it("isInstance(value)", () => {
        expect(isInstance({})).toBeTrue();
        expect(isInstance([])).toBeTrue();
        expect(isInstance(null)).toBeFalse();
        expect(isInstance(1 as unknown)).toBeFalse();
    });

    it("isWeakKey accepts objects, functions and non-registered symbols", () => {
        expect(fn.isWeakKey).toBe(isWeakKey);
        expect(isWeakKey(Object.freeze({}))).toBeTrue();
        expect(isWeakKey(() => undefined)).toBeTrue();
        expect(isWeakKey(Symbol("key"))).toBeTrue();
        expect(isWeakKey(Symbol.iterator)).toBeTrue();
    });

    it("isWeakKey rejects registered symbols and other primitives", () => {
        for (const value of [Symbol.for("key"), null, undefined, false, 0, 0n, "key"]) {
            expect(isWeakKey(value)).toBeFalse();
        }
    });

    it("isNullable(value)", () => {
        expect(isNullable(null)).toBeTrue();
        expect(isNullable(undefined)).toBeFalse();
        expect(isNullable(0 as unknown)).toBeFalse();
        expect(isNullable("" as unknown)).toBeFalse();
    });

    it("isNullish(value)", () => {
        expect(isNullish(null)).toBeTrue();
        expect(isNullish(undefined)).toBeTrue();
        expect(isNullish(0 as unknown)).toBeFalse();
        expect(isNullish("" as unknown)).toBeFalse();
    });

    it("fnify(value)", () => {
        const value = 42;
        const wrapped = fnify(value);

        expect(wrapped()).toBe(42);

        const original = () => 7;
        const same = fnify(original);

        expect(same).toBe(original);
        expect(same()).toBe(7);
    });

    it("defnify(value)", () => {
        expect(defnify(100)).toBe(100);
        expect(defnify(() => 5)).toBe(5);
    });

    it("when selects the callback based on the truthiness of the value", () => {
        const tests: Array<[unknown, boolean]> = [
            ["", false],
            [false, false],
            [1, true],
            ["foo", true],
            [true, true],
            [{}, true],
            [[], true],
        ];

        const actual = tests.map(([value]) =>
            when(
                value,
                () => true,
                () => false,
            ),
        );

        expect(actual).toEqual(tests.map(([, result]) => result));
    });

    it("when(value, then, fallback) should accept plain values", () => {
        expect(when("value", "then", "fallback")).toBe("then");
        expect(when("", "then", "fallback")).toBe("fallback");
        expect(when("", "then")).toBeUndefined();
    });

    it("invoke(target, args)", () => {
        expect(invoke("hello")).toEqual("hello");
        expect(invoke((name: string) => `hello ${name}`, "world")).toEqual("hello world");
        expect(invoke((a: number, b: number) => String(a + b), 1, 2)).toEqual("3");
    });

    it("fn.once calls the function once and reuses its result", () => {
        let called = 0;
        const source = () => {
            called += 1;
            return Math.random();
        };
        const once = fn.once(source);

        const r1 = once();
        const r2 = once();
        expect(r1).toBe(r2);
        expect(called).toBe(1);
    });

    it("toStringValue formats various inputs", () => {
        expect(fn.toStringValue(null)).toBe("null");
        expect(fn.toStringValue(undefined)).toBe("undefined");
        expect(fn.toStringValue(1n)).toBe('"1n"');
        expect(fn.toStringValue(Symbol.for("x")).includes("Symbol(")).toBeTrue();

        const d = new Date("2020-01-01T00:00:00.000Z");

        expect(fn.toStringValue(d)).toBe("2020-01-01T00:00:00.000Z");

        // invalid date falls back to toString()
        const bad = new Date("invalid");

        expect(fn.toStringValue(bad)).toBe(bad.toString());

        // JSON.stringify fallback
        const circular: any = {};

        circular.self = circular;
        const res = fn.toStringValue(circular);

        expect(res).toBe("[object Object]");
    });

    it("is(unknown, function) still detects functions", () => {
        expect(is(() => 1, "function")).toBeTrue();
        expect(is(1, "function")).toBeFalse();
    });

    it("arrow(name, fn) should create a named forwarding function", () => {
        const sum = fn.arrow("sum", (a: number, b: number) => a + b);

        expect(sum.name).toBe("sum");
        expect(sum(1, 2)).toBe(3);
    });

    it("named(name, target) should rename function and class targets", () => {
        const namedFn = fn.named("timesTwo", (value: number) => value * 2);

        class Base {}
        const NamedClass = fn.named("NamedClass", Base);

        expect(namedFn.name).toBe("timesTwo");
        expect(namedFn(2)).toBe(4);
        expect(NamedClass.name).toBe("NamedClass");
        expect(new NamedClass()).toBeInstanceOf(Base);
    });

    it("construct creates an instance from a class or an existing instance", () => {
        class Box {
            constructor(readonly value: number) {}
        }

        const fromConstructor = fn.construct(Box, 42);
        const fromObject = fn.construct(new Box(1), 2);

        expectTypeOf(fromConstructor).toEqualTypeOf<Box>();
        expectTypeOf(fromObject).toEqualTypeOf<Box>();
        expect(fromConstructor).toBeInstanceOf(Box);
        expect(fromConstructor.value).toBe(42);
        expect(fromObject.value).toBe(2);

        // @ts-expect-error The instance overload must not accept a class with invalid arguments.
        fn.construct(Box, "42");
        // @ts-expect-error Box requires a value.
        fn.construct(Box);
        // @ts-expect-error Box accepts only one argument.
        fn.construct(Box, 1, 2);
    });

    it("isThrow and isNotThrow should distinguish throwing callbacks", () => {
        const throws = () => {
            throw new Error("expected");
        };
        const returns = () => "value";

        expect(fn.isThrow(throws)).toBeTrue();
        expect(fn.isThrow(returns)).toBeFalse();
        expect(fn.isNotThrow(throws)).toBeFalse();
        expect(fn.isNotThrow(returns)).toBeTrue();
    });

    it("truify filters falsy values", () => {
        expect([0, 1, "", "x", false, null, undefined].filter(fn.truify)).toEqual([1, "x"]);
    });

    it("combine passes the first result to the second function", () => {
        const describeLength = fn.combine(
            (s: string) => s.length,
            (n) => `length=${n}`,
        );

        expect(describeLength("abc")).toBe("length=3");
    });
});
