import {afterEach, beforeEach, describe, expect, test} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

import {findPackage} from "./workspace.mjs";

let root: string;

beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "unit-cli-"));
});

afterEach(async () => {
    await rm(root, {recursive: true, force: true});
});

async function write(dir: string, manifest: object): Promise<void> {
    await Bun.write(path.join(root, dir, "package.json"), JSON.stringify(manifest));
}

describe("findPackage", () => {
    test.each([{workspaces: ["packages/**"]}, {workspaces: {packages: ["packages/**"]}}])(
        "finds a member of %j from the directory of another member",
        async (manifest) => {
            await write(".", {name: "root", ...manifest});
            await write("packages/one", {name: "@app/one"});
            await write("packages/deep/two", {name: "@app/two"});

            const found = await findPackage("@app/two", path.join(root, "packages/one"));

            expect(found.dir).toBe(path.join(root, "packages/deep/two"));
            expect(found.manifest.name).toBe("@app/two");
        },
    );

    test("finds the root package", async () => {
        await write(".", {name: "root", workspaces: ["packages/*"]});

        expect((await findPackage("root", root)).dir).toBe(root);
    });

    test("finds the nearest package without a workspace", async () => {
        await write(".", {name: "single"});

        expect((await findPackage("single", path.join(root, "src"))).dir).toBe(root);
    });

    test("ignores excluded packages and node_modules", async () => {
        await write(".", {name: "root", workspaces: ["packages/**", "!packages/old"]});
        await write("packages/old", {name: "@app/old"});
        await write("packages/one/node_modules/dependency", {name: "dependency"});

        await expect(findPackage("@app/old", root)).rejects.toThrow('No package "@app/old" in the workspace');
        await expect(findPackage("dependency", root)).rejects.toThrow('No package "dependency" in the workspace');
    });
});
