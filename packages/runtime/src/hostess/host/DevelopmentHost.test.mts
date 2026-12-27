import {afterEach, beforeEach, describe, expect, it, spyOn} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

import {fn} from "@typesec/the";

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

/**
 * An entry point that prints its start, the release of its runtime and each call to `process.exit`.
 * The real exit is delayed, so that a repeated call from another generation also gets into the output.
 */
const entry = (generation: number) => `
import {main, runtime, watch} from ${JSON.stringify(path.resolve(import.meta.dir, "../../index.mts"))};

globalThis.exit ??= process.exit.bind(process);
process.exit = (code) => {
    console.log("exit " + code);
    setTimeout(() => globalThis.exit(code), 100);
};

void main(async () => {
    const {promise: aborted, resolve} = Promise.withResolvers();
    const keepAlive = setInterval(() => {}, 1000);

    runtime().signal.addEventListener("abort", resolve, {once: true});
    runtime().defer(async () => {
        clearInterval(keepAlive);
        await Bun.sleep(10);
        console.log("released ${generation}");
    });

    console.log("started ${generation}");
    await Promise.race([aborted, watch(runtime())]);

    return null;
});
`;

describe("DevelopmentHost under bun --hot", () => {
    let dir: string;

    beforeEach(async () => {
        dir = await mkdtemp(path.join(tmpdir(), "development-host-"));
    });

    afterEach(async () => {
        await rm(dir, {recursive: true, force: true});
    });

    /** Starts the first generation. The process is killed when the test ends. */
    async function start() {
        const file = path.join(dir, "entry.mts");
        await Bun.write(file, entry(1));

        // The file watcher can report a write that precedes the start and cause an extra reload.
        // The pause makes it rare. The assertions do not depend on the number of reloads.
        await Bun.sleep(200);

        const proc = Bun.spawn(["bun", "--hot", "--no-clear-screen", file], {
            env: {...process.env, NODE_ENV: "development"},
            stdin: "ignore",
            stdout: "pipe",
            stderr: "ignore",
        });

        const events: string[] = [];
        const read = (async () => {
            let output = "";

            for await (const chunk of proc.stdout.pipeThrough(new TextDecoderStream())) {
                output += chunk;
                events.splice(0, events.length, ...(output.match(/^(started|released|exit) \d+$/gm) ?? []));
            }
        })();

        /** Waits for the event. After the time limit the assertion shows the events that did occur. */
        const waitFor = async (event: string) => {
            for (let i = 0; i < 300 && !events.includes(event); i++) {
                await Bun.sleep(10);
            }

            expect(events).toContain(event);
        };

        await waitFor("started 1");

        return {
            events,
            exits: () => events.filter((event) => event.startsWith("exit")),
            waitFor,
            async reload(generation: number) {
                await Bun.write(file, entry(generation));
                await waitFor(`started ${generation}`);
            },
            /** Sends the signal and returns the exit code, or "running" if the process ignores the signal. */
            async stop(signal: NodeJS.Signals) {
                proc.kill(signal);
                const code = await Promise.race([proc.exited, Bun.sleep(3000).then(() => "running" as const)]);

                if (code !== "running") {
                    await read;
                }

                return code;
            },
            async [Symbol.asyncDispose]() {
                proc.kill("SIGKILL");
                await proc.exited;
            },
        };
    }

    it("releases the resources of each replaced generation and keeps the process", async () => {
        await using app = await start();

        await app.reload(2);
        await app.waitFor("released 1");

        await app.reload(3);
        await app.waitFor("released 2");

        // A late call to `process.exit` from a replaced generation would appear during this pause.
        await Bun.sleep(200);

        expect(app.exits()).toEqual([]);
        expect(app.events).not.toContain("released 3");
    }, 15_000);

    it.each(["SIGINT", "SIGTERM"] as const)(
        "ends the first generation with code 0 on %s",
        async (signal) => {
            await using app = await start();

            const code = await app.stop(signal);

            expect(app.exits()).toEqual(["exit 0"]);
            expect(app.events.slice(-2)).toEqual(["released 1", "exit 0"]);
            expect(code).toBe(0);
        },
        15_000,
    );

    it.each(["SIGINT", "SIGTERM"] as const)(
        "calls process.exit only from the last generation on %s",
        async (signal) => {
            await using app = await start();

            await app.reload(2);
            await app.waitFor("released 1");
            await app.reload(3);
            await app.waitFor("released 2");

            const code = await app.stop(signal);

            expect(app.exits()).toEqual(["exit 0"]);
            expect(app.events.slice(-2)).toEqual(["released 3", "exit 0"]);
            expect(code).toBe(0);
        },
        15_000,
    );
});
