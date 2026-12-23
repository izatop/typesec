import {describe, expect, it, spyOn} from "bun:test";

import {fn} from "@typesec/the";

import {TestController} from "../../test/TestController.mts";
import {createHost} from "../factory.mts";
import {ProductionHost} from "./ProductionHost.mts";

describe("ProductionHost", () => {
    it("disposes the controller before exiting with the requested code", async () => {
        const controller = new TestController();
        using exit = spyOn(process, "exit").mockImplementationOnce(fn.stub());

        await createHost(controller, "production").close(0);
        expect(controller.disposed).toBeTrue();
        expect(exit).not.toBeCalled();
    });

    it("exits with the requested nonzero code after disposal", async () => {
        const controller = new TestController();
        using exit = spyOn(process, "exit").mockImplementationOnce(fn.stub());

        await createHost(controller, "production").close(2);

        expect(controller.disposed).toBeTrue();
        expect(exit).toHaveBeenCalledTimes(1);
        expect(exit).toBeCalledWith(2);
    });

    it("exits with code one when disposal fails", async () => {
        using exit = spyOn(process, "exit").mockImplementationOnce(fn.stub());
        const controller = new TestController();
        controller.defer(() => {
            throw new Error("Cleanup failed");
        });

        await createHost(controller, "production").close(0);

        expect(exit).toBeCalledWith(1);
    });

    it("aborts on the first shutdown signal and removes both listeners on release", async () => {
        await using controller = new TestController();
        const host = new ProductionHost(controller);
        const signals = ["SIGINT", "SIGTERM"] as const;
        const previous = signals.map((signal) => process.listeners(signal));

        host.watch();

        for (const [i, signal] of signals.entries()) {
            const added = process.listeners(signal).filter((listener) => !previous[i]!.includes(listener));
            expect(added).toHaveLength(1);
            added[0]!(signal);
            expect(controller.signal.reason).toBe("Runtime shutdown requested by SIGINT");
        }

        await host.release();
        for (const [i, signal] of signals.entries()) {
            expect(process.listeners(signal)).toEqual(previous[i]!);
        }
    });
});
