import {describe, expect, it} from "bun:test";

import {runtime} from "../runtime.mts";
import {TaskController} from "./TaskController.mts";

describe("TaskController", () => {
    it("should works", async () => {
        const {main} = runtime;
        const payload: {value: number; children?: TaskController} = {value: 0};
        const task = (nextValue: number) => {
            payload.value = nextValue;
            payload.children = runtime.use();

            return null;
        };

        const nextValue = Math.random();
        const running = main.run(task, nextValue);

        expect(payload.children).toBeInstanceOf(TaskController);
        expect(payload.children?.stack).toEqual([1, 0]);
        expect(main.stack).toEqual([0, 0]);
        expect(running).resolves.toBe(null);
        expect(payload.value).toBe(nextValue);
    });
});
