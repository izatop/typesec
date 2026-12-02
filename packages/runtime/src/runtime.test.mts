import {describe, expect, it} from "bun:test";

import {MainController} from "./controller/MainController.mts";
import {runtime} from "./runtime.mts";

describe("runtime", () => {
    it("should exports function with same returns as main controller", () => {
        expect(runtime()).toBe(runtime.main);
        expect(MainController.singletone()).toBe(runtime.main);
    });
});
