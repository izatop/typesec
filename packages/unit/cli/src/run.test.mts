import {expect, test} from "bun:test";
import path from "node:path";

function start(name: string, env: Record<string, string> = {}, args: string[] = [], flags: string[] = []) {
    return Bun.spawn(["bun", "./run", ...flags, name, ...args], {
        cwd: import.meta.dir,
        env: {...process.env, NODE_ENV: "production", ...env},
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
    });
}

test.each(["SIGINT", "SIGTERM"] as const)(
    "runs the unit of a package until %s and waits for its cleanup",
    async (signal) => {
        await using proc = start("@unit/cli-test");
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

test("accepts several arguments after the package", async () => {
    await using proc = start("@unit/cli-test", {APP_FAILURE: "Port is busy"}, ["one", "two", "--three"]);
    const [out, err] = await Promise.all([proc.stdout.text(), proc.stderr.text()]);

    expect(await proc.exited).toBe(1);
    expect(out + err).toContain("Port is busy");
}, 20_000);

test("exits with code 1 if the unit fails", async () => {
    await using proc = start("@unit/cli-test", {APP_FAILURE: "Port is busy"});
    const [out, err] = await Promise.all([proc.stdout.text(), proc.stderr.text()]);

    expect(await proc.exited).toBe(1);
    expect(out + err).toContain("Port is busy");
}, 20_000);

test("exits with code 1 if the workspace has no such package", async () => {
    await using proc = start("@unit/missing");
    const err = await proc.stderr.text();

    expect(await proc.exited).toBe(1);
    expect(err).toContain('No package "@unit/missing" in the workspace');
}, 20_000);

test.each<{title: string; flags: string[]; env: Record<string, string>}>([
    {title: "the flag", flags: ["--shutdown-timeout", "200ms"], env: {SHUTDOWN_TIMEOUT: "1h"}},
    {title: "the flag before the command run", flags: ["--shutdown-timeout", "200ms", "run"], env: {}},
    {title: "the flag of the command run", flags: ["run", "--shutdown-timeout", "200ms"], env: {}},
    {title: "SHUTDOWN_TIMEOUT", flags: [], env: {SHUTDOWN_TIMEOUT: "200ms"}},
])(
    "ends a hanging process after the time from $title",
    async ({flags, env}) => {
        await using proc = start("@unit/cli-test", {...env, APP_HANG: "1"}, [], flags);
        let output = "";

        for await (const chunk of proc.stdout.pipeThrough(new TextDecoderStream())) {
            if (!output) {
                proc.kill("SIGTERM");
            }

            output += chunk;
        }

        expect(await proc.exited).toBe(1);
        expect(output).not.toContain("released");
    },
    20_000,
);

test("rejects an invalid shutdown timeout before the unit starts", async () => {
    await using proc = start("@unit/cli-test", {SHUTDOWN_TIMEOUT: "5M"});
    const [out, err] = await Promise.all([proc.stdout.text(), proc.stderr.text()]);

    expect(await proc.exited).toBe(1);
    expect(out).toBe("");
    expect(err).toContain("Invalid SHUTDOWN_TIMEOUT");
}, 20_000);
