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
