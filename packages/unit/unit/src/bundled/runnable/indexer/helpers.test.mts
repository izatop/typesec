import {describe, expect, it} from "bun:test";

import {index} from "./helpers.mts";

describe("index", () => {
    it("returns the directory of the module that calls it", () => {
        expect(index(import.meta).path).toBe(import.meta.dir);
    });
});
