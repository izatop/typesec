import {describe, expect, it} from "bun:test";

import {MainController} from "./controller/MainController.mts";
import {main, runtime} from "./runtime.mts";

describe("runtime", () => {
    it("should exports MainController", () => {
        expect(runtime).toBe(MainController.useStore());
    });

    it("should host", async () => {
        {
            await main(() => void 0);
        }

        expect(Hostess.use().env).toBe("test");
        expect(runtime.disposed).toBeFalse();
    });
});
