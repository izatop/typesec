import {describe, expect, it, test} from "bun:test";

import {runtime} from "../runtime.mts";
import {TaskController} from "./TaskController.mts";

describe("TaskController", () => {
    test("runs the task with its argument in a child context and returns its result", async () => {
        const payload: {value: number; children: TaskController} = {value: 0, children: runtime};
        const task = (nextValue: number) => {
            payload.value = nextValue;
            payload.children = runtime.useStore();

            return null;
        };

        const nextValue = Math.random();
        const running = await runtime.run(task, nextValue);

        expect(running).toBe(null);
        expect(payload.children).toBeInstanceOf(TaskController);
        expect(payload.children.stack).toEqual({level: 1, serial: 0});
        expect(runtime.stack).toEqual({level: 0, serial: 0});
        expect(payload.value).toBe(nextValue);
    });

    it("increments sibling serials while a child is active and starts nested children at zero", async () => {
        await using tc10 = runtime.spawn();

        {
            await using tc11 = runtime.spawn();

            expect(tc10.stack).toEqual({level: 1, serial: 0});
            expect(tc11.stack).toEqual({level: 1, serial: 1});
        }

        await using tc12 = runtime.spawn();
        expect(tc12.stack).toEqual({level: 1, serial: 2});

        await using tc20 = tc12.spawn();
        expect(tc20.stack).toEqual({level: 2, serial: 0});
    });

    it("removes a disposed child from its parent and leaves its signal active", async () => {
        const tc10 = runtime.spawn();

        {
            await using _tc10 = tc10;
            expect(runtime.size).toBe(1);
        }

        expect(runtime.size).toBe(0);
        expect(tc10.disposed).toBeTrue();
        expect(tc10.signal.aborted).toBeFalse();
    });
});
