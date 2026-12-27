import {afterEach, beforeAll, beforeEach, describe, expect, type Mock, spyOn, test} from "bun:test";
import path from "node:path";

import {program} from "@commander-js/extra-typings";
import {RuntimeController} from "@typesec/runtime";

// Only a real process shows that `./run` starts the command and that the process ends by itself.
test.each(["SIGINT", "SIGTERM"] as const)(
    "runs the unit of a package until %s and waits for its cleanup",
    async (signal) => {
        await using proc = Bun.spawn(["bun", "./run", "@unit/cli-test"], {
            cwd: import.meta.dir,
            env: {...process.env, NODE_ENV: "production"},
            stdin: "ignore",
            stdout: "pipe",
            stderr: "ignore",
        });
        const decoder = new TextDecoder();
        let output = "";

        for await (const chunk of proc.stdout) {
            const started = output.includes("\n");
            output += decoder.decode(chunk, {stream: true});

            if (!started && output.includes("\n")) {
                proc.kill(signal);
            }
        }

        expect(await proc.exited).toBe(0);
        expect(output).toContain(
            JSON.stringify({name: "@unit/cli-test", path: path.join(import.meta.dir, "test/app")}),
        );
        expect(output).toContain("stopped");
        expect(output).toContain("released");
    },
    20_000,
);

describe("command line", () => {
    // Without the types of the settings, a test can assign an invalid value.
    const env: Record<string, string | undefined> = process.env;
    const names = ["APP_FAILURE", "SHUTDOWN_TIMEOUT"] as const;
    const previous = names.map((name) => [name, env[name]] as const);
    let start: Mock<typeof RuntimeController.start>;

    const run = (...args: string[]) => program.parseAsync(args, {from: "user"});

    beforeAll(async () => {
        // The module parses the arguments of the test process on import.
        using _parse = spyOn(program, "parseAsync").mockResolvedValue(program);
        await import("./run.mjs");
    });

    beforeEach(() => {
        names.forEach((name) => delete env[name]);
        start = spyOn(RuntimeController, "start").mockResolvedValue(undefined);
    });

    afterEach(() => {
        start.mockRestore();

        for (const [name, value] of previous) {
            if (value === undefined) delete env[name];
            else env[name] = value;
        }
    });

    test.each([{args: []}, {args: ["one", "two", "--three"]}])(
        "passes a failure of the unit to the runtime with the arguments %j",
        async ({args}) => {
            env.APP_FAILURE = "Port is busy";

            await run("@unit/cli-test", ...args);

            expect(start).toHaveBeenCalledTimes(1);
            await expect(start.mock.calls[0]![0]()).rejects.toThrow("Port is busy");
        },
    );

    test("rejects a package that is not in the workspace", async () => {
        await expect(run("@unit/missing")).rejects.toThrow('No package "@unit/missing" in the workspace');
        expect(start).not.toHaveBeenCalled();
    });

    test.each<{title: string; flags: string[]; value?: string}>([
        {title: "the flag", flags: ["--shutdown-timeout", "200ms"], value: "1h"},
        {title: "the flag before the command run", flags: ["--shutdown-timeout", "200ms", "run"]},
        {title: "the flag of the command run", flags: ["run", "--shutdown-timeout", "200ms"]},
        {title: "SHUTDOWN_TIMEOUT", flags: [], value: "200ms"},
    ])("limits the shutdown to the time from $title", async ({flags, value}) => {
        if (value) env.SHUTDOWN_TIMEOUT = value;

        await run(...flags, "@unit/cli-test");

        expect(start.mock.calls.map(([, options]) => options)).toEqual([{shutdownTimeout: "200ms"}]);
    });

    test("rejects an invalid shutdown timeout before the unit starts", async () => {
        env.SHUTDOWN_TIMEOUT = "5M";

        await expect(run("@unit/cli-test")).rejects.toThrow("Invalid SHUTDOWN_TIMEOUT");
        expect(start).not.toHaveBeenCalled();
    });
});
