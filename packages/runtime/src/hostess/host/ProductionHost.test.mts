import {describe, expect, it, jest, spyOn} from "bun:test";

import {fn, fromEntries, ShutdownException} from "@typesec/the";

import {TestController} from "../../test/TestController.mts";
import {createHost} from "../factory.mts";
import {ProductionHost} from "./ProductionHost.mts";

describe("ProductionHost", () => {
    it("disposes the controller before exiting with the requested code", async () => {
        const controller = new TestController();
        using exit = spyOn(process, "exit").mockImplementationOnce(fn.stub());
        using host = createHost(controller, "production");

        await host.close(0);
        expect(controller.disposed).toBeTrue();
        expect(exit).not.toBeCalled();
    });

    it("exits with the requested nonzero code after disposal", async () => {
        const controller = new TestController();
        using exit = spyOn(process, "exit").mockImplementationOnce(fn.stub());
        using host = createHost(controller, "production");

        await host.close(2);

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
        using host = createHost(controller, "production");

        await host.close(0);

        expect(exit).toBeCalledWith(1);
    });

    it("exits with code two if the process is still alive five seconds after the release", async () => {
        jest.useFakeTimers();

        try {
            using exit = spyOn(process, "exit").mockImplementation(fn.stub());
            using host = createHost(new TestController(), "production");

            await host.close(0);
            jest.advanceTimersByTime(4_999);
            expect(exit).not.toBeCalled();

            jest.advanceTimersByTime(1);
            expect(exit).toHaveBeenCalledTimes(1);
            expect(exit).toBeCalledWith(2);
        } finally {
            jest.useRealTimers();
        }
    });

    it("aborts on the first shutdown signal and removes both listeners at once", async () => {
        await using controller = new TestController();
        using host = new ProductionHost(controller);
        const signals = ["SIGINT", "SIGTERM"] as const;
        const previous = fromEntries(signals.map((signal) => [signal, process.listeners(signal)] as const));

        host.watch();
        for (const signal of signals) {
            const added = process.listeners(signal).filter((listener) => !previous[signal].includes(listener));
            expect(added).toHaveLength(1);
        }

        process.emit(signals[0], signals[0]);
        expect(controller.signal.reason).toEqual(new ShutdownException("SIGINT"));

        for (const signal of signals) {
            expect(process.listeners(signal)).toEqual(previous[signal]);
        }

        await host.release();
    });
});
