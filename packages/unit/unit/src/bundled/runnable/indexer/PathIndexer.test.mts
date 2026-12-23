import {afterEach, beforeEach, describe, expect, it} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

import {PathIndexer} from "./PathIndexer.mts";

describe("PathIndexer", () => {
    let dir: string;
    let indexer: PathIndexer;

    beforeEach(async () => {
        dir = await mkdtemp(join(tmpdir(), "path-indexer-"));
        indexer = new PathIndexer({dir, path: `${dir}/@indexer.mts`} as ImportMeta);
    });

    afterEach(async () => {
        await rm(dir, {recursive: true, force: true});
    });

    async function write(...files: string[]): Promise<void> {
        for (const file of files) {
            await Bun.write(join(dir, file), "export default 1;");
        }
    }

    async function writeAlias(directory: string, alias: string): Promise<void> {
        const source = JSON.stringify(import.meta.resolve("./PathIndexer.mts"));

        await Bun.write(
            join(dir, directory, "@metadata.mts"),
            `import {PathIndexer} from ${source};
            export default new PathIndexer(import.meta).meta({alias: ${JSON.stringify(alias)}});`,
        );
    }

    it("finds modules in subdirectories", async () => {
        await write("index.mts", "users/[id]/@get.ts", "view.tsx");

        expect(indexer.entries()).toEqual([
            {path: "index", file: `${dir}/index.mts`},
            {path: "users/[id]/@get", file: `${dir}/users/[id]/@get.ts`},
            {path: "view", file: `${dir}/view.tsx`},
        ]);
    });

    it("skips service files, declarations, tests and other formats", async () => {
        await write(
            "@indexer.mts",
            ".service.mts",
            ".hidden/a.mts",
            "types.d.ts",
            "a.test.mts",
            "b.integration.test.mts",
            "notes.md",
        );

        expect(indexer.entries()).toEqual([]);
    });

    it("replaces the names of directories with their aliases", async () => {
        await write(
            "well-known/security.txt.mts",
            "well-known/nested/a.mts",
            "well-known.mts",
            "other/well-known/b.mts",
        );
        await writeAlias("well-known", ".well-known");
        await writeAlias("well-known/nested", "inner");

        expect(indexer.entries().map(({path}) => path)).toEqual([
            "other/well-known/b",
            "well-known",
            ".well-known/inner/a",
            ".well-known/security.txt",
        ]);
    });

    it("rejects two modules with the same path", async () => {
        await write("a/x.mts", "b/x.mts");
        await writeAlias("a", "b");

        expect(() => indexer.entries()).toThrow('have the same path "b/x"');
    });

    it("rejects invalid metadata", async () => {
        await write("a/@metadata.mts");
        expect(() => indexer.entries()).toThrow("was not created with PathIndexer.meta");

        await rm(join(dir, "a"), {recursive: true});
        await write("@metadata.mts");
        expect(() => indexer.entries()).toThrow("must be in a subdirectory");
    });

    it("rejects an alias that is not one path segment", () => {
        expect(() => indexer.meta({alias: ""})).toThrow("must be one path segment");
        expect(() => indexer.meta({alias: "a/b"})).toThrow("must be one path segment");
    });
});
