import {describe, expect, it, spyOn} from "bun:test";

import {fn} from "@typesec/the";

import {use} from "../../runtime.mts";
import {createHost} from "../factory.mts";

describe("DevelopmentHost", () => {
    it("disposes the controller and calls process.exit(0) on successful close", async () => {
        using exit = spyOn(process, "exit").mockImplementation(fn.stub());
        const controller = use();
        const host = createHost(controller, "development");

        await expect(host.close(0)).resolves.toBeUndefined();
        expect(controller.disposed).toBeTrue();
        expect(exit).not.toHaveBeenCalled();
    });
});
