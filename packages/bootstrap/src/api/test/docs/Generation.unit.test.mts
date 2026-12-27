import {afterEach, beforeEach, describe, expect, spyOn, test} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

import {apiCommand} from "../../command.mjs";

describe("api docs", () => {
    let root: string;
    const file = (relative: string) => Bun.file(path.join(root, "packages", relative));
    const readme = () => file("tools/README.md");
    const run = async (...args: string[]) => {
        using _cwd = spyOn(process, "cwd").mockReturnValue(root);
        using write = spyOn(process.stdout, "write").mockReturnValue(true);
        const previous = process.exitCode;

        try {
            process.exitCode = 0;
            await apiCommand("typesec-api").parseAsync(["docs", ...args], {from: "user"});

            return {code: process.exitCode, output: write.mock.calls.map(([text]) => text).join("")};
        } finally {
            process.exitCode = previous ?? 0;
        }
    };

    beforeEach(async () => {
        root = await mkdtemp(path.join(tmpdir(), "typesec-docs-"));
        await Bun.write(file("tsconfig.json"), JSON.stringify({references: [{path: "./tools"}, {path: "./other"}]}));
        await Bun.write(
            file("tools/package.json"),
            JSON.stringify({
                name: "@example/tools",
                description: "Count items.",
                exports: {".": "./src/index.mts"},
            }),
        );
        await Bun.write(
            file("other/package.json"),
            JSON.stringify({name: "@example/other", description: "Other tools."}),
        );
        await Bun.write(
            file("tools/src/index.mts"),
            `/**
 * Counts items.
 *
 * @category collection
 * @deprecated Use length.
 * @see length
 * @example count(["one"])
 */
export function count(items: string[]): number { return items.length; }
export const array = {count};
`,
        );
        await Bun.write(file("tools/src/private.mts"), "export const secret = 1;");
    });

    afterEach(async () => {
        await rm(root, {recursive: true, force: true});
    });

    test("assembles guides in order and groups a public function with its namespace alias", async () => {
        await Bun.write(file("tools/doc/quick-start.md"), "## Quick start\n\n[Source](../src/index.mts)");
        await Bun.write(file("tools/doc/architecture.md"), "## Concepts\n\n![Diagram](diagram.png)");
        await Bun.write(
            file("tools/doc/advanced-usage.md"),
            [
                "## Advanced usage",
                "",
                "[Web](https://example.com) [Here](#concepts)",
                "",
                "```text",
                "[Example](../example)",
                "```",
            ].join("\n"),
        );

        expect((await run("--package", "tools")).code).toBe(0);
        const text = await readme().text();

        expect(text).toContain("# @example/tools\n\nCount items.");
        expect(text).toContain("[Quick start](#quick-start)");
        expect(text).toMatch(/## Quick start[\s\S]+## Concepts[\s\S]+## Advanced usage[\s\S]+## API reference/);
        expect(text).toContain("[Source](src/index.mts)");
        expect(text).toContain("![Diagram](doc/diagram.png)");
        expect(text).toContain("[Web](https://example.com) [Here](#concepts)");
        expect(text).toContain("[Example](../example)");
        expect(text).toContain("### API collection");
        expect(text).toContain("`count`, `array.count`");
        expect(text.split("Counts items.")).toHaveLength(2);
        expect(text).toContain("array.count(items: string[]): number");
        expect(text).toContain('count(["one"])');
        expect(text).toContain("**Deprecated** Use length.");
        expect(text).toContain("See also: length");
        expect(text).not.toContain("secret");
        expect(await file("other/README.md").exists()).toBeFalse();
    });

    test("reports missing and stale files without writing and leaves current files unchanged", async () => {
        expect((await run("--check")).code).toBe(1);
        expect(await readme().exists()).toBeFalse();

        expect((await run()).code).toBe(0);
        expect((await run("--check")).code).toBe(0);
        expect((await run()).output).toBe("");
        expect(await file("other/README.md").text()).not.toContain("## Table of contents");

        const before = await readme().text();
        await Bun.write(file("tools/doc/architecture.md"), "## Model\n\nOne input.");
        const stale = await run("--package", "@example/tools", "--check");

        expect(stale.code).toBe(1);
        expect(stale.output).toContain("Outdated packages/tools/README.md");
        expect(await readme().text()).toBe(before);
    });

    test("protects manual files and validates all packages before writing", async () => {
        await Bun.write(readme(), "# Handwritten");

        expect((await run()).code).toBe(1);
        expect(await readme().text()).toBe("# Handwritten");
        expect(await file("other/README.md").exists()).toBeFalse();
    });

    test("rejects partial and ambiguous package names", async () => {
        expect((await run("--package", "tool")).code).toBe(1);
        await Bun.write(file("other/package.json"), JSON.stringify({name: "@other/tools", description: "Other."}));

        expect((await run("--package", "tools")).code).toBe(1);
        expect((await run("--package", "@example/tools")).code).toBe(0);
        expect(await file("other/README.md").exists()).toBeFalse();
    });

    test("reports an unnamed package before indexing symbols", async () => {
        await Bun.write(file("other/package.json"), JSON.stringify({description: "Other."}));

        expect((await run()).output).toContain("requires a name");
        expect(await readme().exists()).toBeFalse();
    });

    test("rejects guide titles that would duplicate a generated anchor", async () => {
        await Bun.write(file("tools/doc/architecture.md"), "## API reference");

        expect((await run()).output).toContain("duplicate heading");
        expect(await readme().exists()).toBeFalse();
    });

    test("reports a missing description or malformed guide before creating a README", async () => {
        await Bun.write(file("other/package.json"), JSON.stringify({name: "@example/other"}));
        expect((await run()).output).toContain("requires a description");

        await Bun.write(file("tools/doc/quick-start.md"), "# Title");
        expect((await run("--package", "tools")).output).toContain("level-two heading");
        expect(await readme().exists()).toBeFalse();
    });
});
