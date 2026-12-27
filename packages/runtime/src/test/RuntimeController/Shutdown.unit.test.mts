import {afterEach, beforeEach, describe, expect, it} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "runtime-shutdown-"));
});

afterEach(async () => {
    await rm(dir, {recursive: true, force: true});
});

/**
 * Runs the task body in `main` and optionally sends SIGTERM after the body prints "ready".
 * Returns the exit code, or "running" if the process does not end.
 */
async function run(body: string, signal?: NodeJS.Signals, limit = 3000) {
    const file = path.join(dir, "entry.mts");
    const runtime = JSON.stringify(path.resolve(import.meta.dir, "../../index.mts"));
    await Bun.write(
        file,
        `import {main, runtime, use} from ${runtime};

        // A pending promise does not keep the process alive.
        const keepAlive = setInterval(() => {}, 1000);

        void main(async () => {
            runtime().defer(() => {
                clearInterval(keepAlive);
                console.log("released");
            });
            ${body}

            return null;
        });`,
    );

    await using proc = Bun.spawn(["bun", file], {
        env: {...process.env, NODE_ENV: "production"},
        stdin: "ignore",
        stdout: "pipe",
        stderr: "ignore",
    });

    let output = "";
    let sent = false;
    const read = (async () => {
        for await (const chunk of proc.stdout.pipeThrough(new TextDecoderStream())) {
            output += chunk;

            if (signal && !sent && /^ready$/m.test(output)) {
                sent = true;
                proc.kill(signal);
            }
        }
    })();

    const code = await Promise.race([proc.exited, Bun.sleep(limit).then(() => "running" as const)]);

    if (code === "running") {
        proc.kill("SIGKILL");
    }

    await read;

    return {code, events: output.match(/^(ready|stopped|released)$/gm) ?? []};
}

describe("RuntimeController shutdown", () => {
    it("lets a nested task finish its work when use().signal aborts", async () => {
        const result = await run(
            `await use().run(async () => {
                const {signal} = use();
                console.log("ready");

                while (!signal.aborted) {
                    await Bun.sleep(5);
                }

                console.log("stopped");
            });`,
            "SIGTERM",
        );

        expect(result).toEqual({code: 0, events: ["ready", "stopped", "released"]});
    }, 10_000);

    it("exits with code 0 if the signal interrupts a wait and the task does not catch the abort", async () => {
        const result = await run(`console.log("ready"); await use().wait(60_000);`, "SIGTERM");

        expect(result).toEqual({code: 0, events: ["ready", "released"]});
    }, 10_000);

    it("exits with code 0 if the task wraps the abort in its own error", async () => {
        const result = await run(
            `console.log("ready");
            await use().wait(60_000).catch((cause) => {
                throw new Error("Import interrupted", {cause});
            });`,
            "SIGTERM",
        );

        expect(result).toEqual({code: 0, events: ["ready", "released"]});
    }, 10_000);

    it("exits with code 1 if the task fails for another reason after the signal", async () => {
        const result = await run(
            `const aborted = new Promise((resolve) => runtime().signal.addEventListener("abort", resolve));
            console.log("ready");
            await aborted;
            throw new Error("Cannot save the state");`,
            "SIGTERM",
        );

        expect(result).toEqual({code: 1, events: ["ready", "released"]});
    }, 10_000);

    it.each([
        {title: "a successful task", body: "", signal: undefined},
        {
            title: "a shutdown signal",
            body: `console.log("ready"); await use().wait(60_000);`,
            signal: "SIGTERM" as const,
        },
    ])(
        "exits with code 2 if a timer stays open after $title",
        async ({body, signal}) => {
            const result = await run(`setInterval(() => {}, 1000); ${body}`, signal, 8_000);

            expect(result).toEqual({code: 2, events: signal ? ["ready", "released"] : ["released"]});
        },
        12_000,
    );

    it("exits with code 1 if a task aborts without a signal and does not catch the abort", async () => {
        const result = await run(`use().abort("Cancelled"); await use().wait(60_000);`);

        expect(result).toEqual({code: 1, events: ["released"]});
    }, 10_000);
});
