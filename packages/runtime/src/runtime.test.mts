import {describe, expect, it} from "bun:test";

import {MainController} from "./controller/MainController.mts";
import {main, runtime} from "./runtime.mts";

describe("runtime", () => {
    it("exposes the shared MainController instance", () => {
        expect(runtime).toBe(MainController.useStore());
    });

    it("keeps the runtime open after main finishes on the test host", async () => {
        {
            await main(() => void 0);
        }

        expect(Hostess.use().env).toBe("test");
        expect(runtime.disposed).toBeFalse();
    });
});
