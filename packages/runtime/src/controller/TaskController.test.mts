import {describe, expect, it} from "bun:test";

import {use} from "../runtime.mts";
import {TestController} from "../test/TestController.mts";

describe("TaskController", () => {
    it("freezes stack coordinates and labels at creation", async () => {
        await using root = new TestController();
        await using child = root.spawn("Report");
        await using unnamed = root.spawn();

        expect(Object.isFrozen(root.stack)).toBeTrue();
        expect(Reflect.set(child.stack, "level", 4)).toBeFalse();
        expect(Reflect.set(child.stack, "serial", 2)).toBeFalse();
        expect(Reflect.set(child.stack, "label", "Changed")).toBeFalse();
        expect(Reflect.set(unnamed.stack, "label", "Added")).toBeFalse();
        expect(child.stack).toEqual({level: 1, serial: 0, label: "Report"});
    });

    it("counts direct children and resets sibling numbers when the last child leaves", async () => {
        await using root = new TestController();
        expect(root.stack).toEqual({level: 0, serial: 0, label: "Runtime"});

        {
            await using first = root.spawn();
            await using nested = first.spawn();
            expect(first.stack).toEqual({level: 1, serial: 0});
            expect(nested.stack).toEqual({level: 2, serial: 0});
            expect(root.size).toBe(1);
            expect(first.size).toBe(1);

            {
                await using second = root.spawn();
                expect(second.stack).toEqual({level: 1, serial: 1});
                expect(root.size).toBe(2);
            }

            await using third = root.spawn();
            expect(third.stack).toEqual({level: 1, serial: 2});
        }

        expect(root.size).toBe(0);
        await using next = root.spawn();
        expect(next.stack).toEqual({level: 1, serial: 0});
    });

    it("tracks the child during run and reports hasParent() as false only for the root", async () => {
        await using root = new TestController();
        expect(root.hasParent()).toBeFalse();

        await root.run(() => {
            expect(use().hasParent()).toBeTrue();
            expect(root.size).toBe(1);
            return null;
        });

        expect(root.size).toBe(0);
    });
});
