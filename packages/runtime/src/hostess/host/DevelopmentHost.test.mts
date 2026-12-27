import {describe, expect, it, jest, spyOn} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

import {fn} from "@typesec/the";

import {RuntimeController} from "../../controller/RuntimeController.mts";
import {watch} from "../../runtime.mts";
import {importRuntime} from "../../test/importRuntime.mts";
import {TestController} from "../../test/TestController.mts";
import {createHost} from "../factory.mts";

describe("DevelopmentHost", () => {
    it("disposes the controller and keeps the process after a successful close without a signal", async () => {
        const controller = new TestController();
        using exit = spyOn(process, "exit").mockImplementation(fn.stub());
        using host = createHost(controller, "development");

        await host.close(0);

        expect(controller.disposed).toBeTrue();
        expect(exit).not.toHaveBeenCalled();
    });

    it("exits with the requested nonzero code after disposal", async () => {
        const controller = new TestController();
        using exit = spyOn(process, "exit").mockImplementation(fn.stub());
        using host = createHost(controller, "development");

        await host.close(2);

        expect(controller.disposed).toBeTrue();
        expect(exit.mock.calls).toEqual([[2]]);
    });
});

/** Runs generations of an application in this process and replaces them as `bun --hot` does. */
async function createApp() {
    const {Hostess}: typeof import("../Hostess.mts") = await import(`../Hostess.mts?test=${crypto.randomUUID()}`);
    const events: string[] = [];
    const generations: (typeof RuntimeController)[] = [];
    const running: Promise<void>[] = [];

    jest.useFakeTimers();
    const exit = spyOn(process, "exit").mockImplementation(fn.stub());
    const current = spyOn(RuntimeController, "use").mockImplementation(() => generations.at(-1)!.use());

    async function start() {
        const generation = generations.push(await importRuntime("development"));

        // The first generation installs the manager. Each reload increments it before the entry point starts.
        if (generation === 1) {
            expect(Hostess.use().runtime).toBe(generations[0]!.use());
        } else {
            await Hostess.increment();
        }

        const runtime = generations.at(-1)!;
        runtime.use().defer(() => void events.push(`released ${generation}`));
        running.push(
            runtime.start(async () => {
                const aborted = Promise.withResolvers<void>();
                runtime.use().signal.addEventListener("abort", () => aborted.resolve(), {once: true});

                events.push(`started ${generation}`);
                await Promise.race([aborted.promise, watch(runtime.use())]);

                return null;
            }),
        );
    }

    await start();

    return {
        events,
        exit,
        async reload() {
            const {promise: released, resolve} = Promise.withResolvers<void>();
            Hostess.use().once("release.done", () => resolve());

            await start();
            jest.advanceTimersByTime(1);
            await released;
            await running.at(-2);
        },
        async stop(signal: NodeJS.Signals) {
            process.emit(signal, signal);
            await Promise.all(running);

            // The host exits in `setImmediate`, which fake timers do not replace.
            await new Promise((resolve) => setImmediate(resolve));
        },
        async [Symbol.asyncDispose]() {
            for (const generation of generations) {
                await generation.use().disposeAsync();
                generation.use().getHost().dispose();
            }

            current.mockRestore();
            exit.mockRestore();
            jest.useRealTimers();
        },
    };
}

describe("DevelopmentHost generations", () => {
    it("releases the resources of each replaced generation and keeps the process", async () => {
        await using app = await createApp();

        await app.reload();
        expect(app.events).toEqual(["started 1", "started 2", "released 1"]);

        await app.reload();
        expect(app.events).toEqual(["started 1", "started 2", "released 1", "started 3", "released 2"]);

        await new Promise((resolve) => setImmediate(resolve));
        expect(app.exit).not.toHaveBeenCalled();
    });

    it.each(["SIGINT", "SIGTERM"] as const)("ends the first generation with code 0 on %s", async (signal) => {
        await using app = await createApp();

        await app.stop(signal);

        expect(app.events).toEqual(["started 1", "released 1"]);
        expect(app.exit.mock.calls).toEqual([[0]]);
    });

    it.each(["SIGINT", "SIGTERM"] as const)(
        "calls process.exit only from the last generation on %s",
        async (signal) => {
            await using app = await createApp();

            await app.reload();
            await app.reload();
            await app.stop(signal);

            expect(app.events.slice(-2)).toEqual(["released 2", "released 3"]);
            expect(app.exit.mock.calls).toEqual([[0]]);
        },
    );
});

const entry = (generation: number) => `
import {main, runtime, watch} from ${JSON.stringify(path.resolve(import.meta.dir, "../../index.mts"))};

void main(async () => {
    const aborted = Promise.withResolvers();
    const keepAlive = setInterval(() => {}, 1000);

    runtime().signal.addEventListener("abort", aborted.resolve, {once: true});
    runtime().defer(() => {
        clearInterval(keepAlive);
        console.log("released ${generation}");
    });

    console.log("started ${generation}");
    await Promise.race([aborted.promise, watch(runtime())]);

    return null;
});
`;

// Only a real process shows that `bun --hot` evaluates the runtime again and that the signal ends the process.
it("releases a generation after a reload by bun --hot and ends the process on SIGTERM", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "development-host-"));

    try {
        const file = path.join(dir, "entry.mts");
        await Bun.write(file, entry(1));

        await using proc = Bun.spawn(["bun", "--hot", "--no-clear-screen", file], {
            env: {...process.env, NODE_ENV: "development"},
            stdin: "ignore",
            stdout: "pipe",
            stderr: "ignore",
        });

        let output = "";
        let reloaded = false;
        let stopped = false;
        for await (const chunk of proc.stdout.pipeThrough(new TextDecoderStream())) {
            output += chunk;

            if (!reloaded && output.includes("started 1\n")) {
                reloaded = true;
                await Bun.write(file, entry(2));
            }

            if (!stopped && output.includes("started 2\n") && output.includes("released 1\n")) {
                stopped = true;
                proc.kill("SIGTERM");
            }
        }

        expect(await proc.exited).toBe(0);
        expect(output).toEndWith("released 2\n");
    } finally {
        await rm(dir, {recursive: true, force: true});
    }
}, 15_000);
