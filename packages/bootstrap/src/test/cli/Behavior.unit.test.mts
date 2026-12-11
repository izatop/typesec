import {afterEach, beforeEach, expect, test} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

const bin = path.resolve(import.meta.dir, "../../../bin/typesec");

let outside: string;

beforeEach(async () => {
    outside = await mkdtemp(path.join(tmpdir(), "typesec-cli-"));
});

afterEach(async () => {
    await rm(outside, {recursive: true, force: true});
});

async function run(...args: string[]): Promise<string> {
    const proc = Bun.spawn(["bun", bin, ...args], {cwd: outside, stdin: "ignore", stdout: "pipe", stderr: "pipe"});
    const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
    await proc.exited;

    return out + err;
}

test("routes api to the index of its own checkout", async () => {
    expect(await run("api", "search", "array.uniq")).toContain("@typesec/the/array");
}, 20_000);

test.each([{command: ["sync"]}, {command: ["bootstrap", "sync"]}])(
    "routes %j and refuses a TypeSec checkout outside vendor/",
    async ({command}) => {
        await Bun.write(path.join(outside, "package.json"), JSON.stringify({name: "app"}));

        const output = await run(...command, "--no-install");

        expect(output).toContain("TypeSec has to sit in vendor/");
        expect(await Bun.file(path.join(outside, "tsconfig.json")).exists()).toBeFalse();
    },
    20_000,
);

test("sync -t initializes an empty directory and reuses its submodule on the next run", async () => {
    const checkout = path.resolve(import.meta.dir, "../../../../..");
    const args = ["bun", bin, "sync", "-t", outside, "--no-install"];
    // Clone the local checkout in place of contacting GitHub.
    const env = {
        ...process.env,
        GIT_CONFIG_COUNT: "2",
        GIT_CONFIG_KEY_0: `url.file://${checkout}.insteadOf`,
        GIT_CONFIG_VALUE_0: "https://github.com/izatop/typesec.git",
        GIT_CONFIG_KEY_1: "protocol.file.allow",
        GIT_CONFIG_VALUE_1: "always",
    };

    await Bun.$`${args}`.env(env).quiet();
    const manifest = await Bun.file(path.join(outside, "package.json")).json();

    expect(manifest.devDependencies["@typesec/bootstrap"]).toBe("workspace:*");
    expect(await Bun.file(path.join(outside, ".vscode/settings.json")).exists()).toBeTrue();
    expect((await Bun.$`git ls-files --stage vendor/typesec`.cwd(outside).text()).startsWith("160000 ")).toBeTrue();
    expect(await Bun.$`${args}`.env(env).text()).toBe("");
}, 20_000);
