import {describe, expect, it} from "bun:test";

import {TestController} from "../../test/TestController.mts";
import {TestHost} from "./TestHost.mts";

describe("TestHost", () => {
    it("resolves close(0) with undefined and leaves the controller open", async () => {
        const controller = new TestController();
        const host = new TestHost(controller);
        const pending = host.close(0, "Normal");

        expect(controller.disposed).toBeFalse();
        await expect(pending).resolves.toBeUndefined();
    });

    it("provides empty watch and release hooks", () => {
        const host = new TestHost(new TestController());

        expect(host.watch.toString()).toMatchSnapshot();
        expect(host.release.toString()).toMatchSnapshot();
    });

    it("keeps the controller open when closed with a nonzero exit code", async () => {
        const controller = new TestController();

        const host = new TestHost(controller);
        await host.close(1, "Task failed");

        expect(controller.disposed).toBeFalse();
    });
});
