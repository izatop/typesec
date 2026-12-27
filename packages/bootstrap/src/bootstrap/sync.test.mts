import {afterEach, beforeEach, describe, expect, test} from "bun:test";
import {cp, lstat, mkdir, mkdtemp, readdir, readlink, rm, symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

import {type ScriptChoice, sync, type SyncPrompt} from "./sync.mjs";

const checkout = path.resolve(import.meta.dir, "../../../..");
const template = path.resolve(import.meta.dir, "../files");
const now = new Date("2026-11-13T10:20:30.000Z");
const stamp = "2026-11-13T10-20-30-000Z";

let target: string;
let source: string;

beforeEach(async () => {
    target = await mkdtemp(path.join(tmpdir(), "typesec-sync-"));
    source = path.join(target, "vendor", "typesec");
    await Bun.write(path.join(source, "package.json"), Bun.file(path.join(checkout, "package.json")));
});

afterEach(async () => {
    await rm(target, {recursive: true, force: true});
});

const read = (file: string) => Bun.file(path.join(target, file)).text();
const manifest = async () => JSON.parse(await read("package.json"));
const writeManifest = (value: object) => Bun.write(path.join(target, "package.json"), JSON.stringify(value));

function prompt(files: boolean, scripts: ScriptChoice[] = [], removals = false): SyncPrompt & {asked: string[]} {
    const asked: string[] = [];

    return {
        asked,
        async replaceFile(file) {
            asked.push(file);

            return files;
        },
        async replaceScript(name) {
            asked.push(name);

            return scripts.shift() ?? "keep";
        },
        async removeScript(name) {
            asked.push(`remove ${name}`);

            return removals;
        },
        async removeDependency(name) {
            asked.push(`remove ${name}`);

            return removals;
        },
    };
}

/** A project set up by the TypeSec that shipped `tsgo`, before `bun check` and `typescript@7`. */
const legacy = () =>
    writeManifest({
        name: "app",
        workspaces: {packages: [], catalogs: {build: {"@typescript/native-preview": "^7.0.0-dev.20260707.2"}}},
        scripts: {check: "bun tsgo -b packages", "check:watch": "bun tsgo -b packages -w"},
        devDependencies: {"@typescript/native-preview": "catalog:build"},
    });

describe("sync", () => {
    test("ships the configuration TypeSec itself uses", async () => {
        const files = await Array.fromAsync(new Bun.Glob("**/*").scan({cwd: template, dot: true}));

        for (const file of files) {
            if (file === ".vscode/settings-deletions.json") continue;

            const own = await Bun.file(path.join(checkout, file)).text();

            expect(own, file).toBe(await Bun.file(path.join(template, file)).text());
        }
    });

    test("ships the scripts TypeSec itself uses", async () => {
        const logs: string[] = [];

        await Bun.write(path.join(target, "package.json"), Bun.file(path.join(checkout, "package.json")));

        await sync({target, source, now, log: (line) => logs.push(line)});

        expect(logs.filter((line) => line.startsWith("scripts:"))).toEqual(["scripts: added typesec:api"]);
        expect(logs.filter((line) => /^(devD|d)ependencies:/.test(line))).toEqual([]);
    });

    test("removes an obsolete script and dependency with their catalog entries when the prompt agrees", async () => {
        await legacy();
        const answers = prompt(false, ["replace"], true);

        await sync({target, source, now, prompt: answers});

        const {scripts, devDependencies, workspaces} = await manifest();

        expect(answers.asked).toContain("remove check:watch");
        expect(answers.asked).toContain("remove @typescript/native-preview");
        expect(scripts["check:watch"]).toBeUndefined();
        expect(scripts.check).toBe("bun check -b -p packages");
        expect(scripts["check:tsc:watch"]).toBe("bun tsc -b packages -w");
        expect(devDependencies["@typescript/native-preview"]).toBeUndefined();
        expect(devDependencies.typescript).toBe("catalog:build");
        expect(workspaces.catalogs.build["@typescript/native-preview"]).toBeUndefined();
        expect(workspaces.catalogs.build.typescript).toBeDefined();
    });

    test("keeps an obsolete script and dependency when the prompt declines", async () => {
        await legacy();

        await sync({target, source, now, prompt: prompt(false, ["keep"], false)});

        const {scripts, devDependencies, workspaces} = await manifest();

        expect(scripts["check:watch"]).toBe("bun tsgo -b packages -w");
        expect(devDependencies["@typescript/native-preview"]).toBe("catalog:build");
        expect(workspaces.catalogs.build["@typescript/native-preview"]).toBe("^7.0.0-dev.20260707.2");
    });

    test("keeps obsolete scripts and dependencies without a prompt", async () => {
        await legacy();
        const logs: string[] = [];

        await sync({target, source, now, log: (line) => logs.push(line)});

        const {scripts, devDependencies} = await manifest();

        expect(scripts["check:watch"]).toBe("bun tsgo -b packages -w");
        expect(devDependencies["@typescript/native-preview"]).toBe("catalog:build");
        expect(logs).toContain(
            "scripts: kept check:watch (bun tsgo -b packages -w), TypeSec replaced it with check:tsc:watch",
        );
        expect(logs).toContain("devDependencies: kept @typescript/native-preview, TypeSec replaced it with typescript");
    });

    test("scaffolds an empty project and installs", async () => {
        const installed: string[] = [];

        await writeManifest({name: "app"});

        await sync({target, source, now, install: async (dir) => void installed.push(dir)});

        const result = await manifest();
        const typesec = await Bun.file(path.join(checkout, "package.json")).json();

        expect(await read("bunfig.toml")).toBe(await Bun.file(path.join(template, "bunfig.toml")).text());
        expect(await read(".vscode/settings.json")).toContain("jkillian.custom-local-formatters");
        expect(result.workspaces.packages).toEqual(["vendor/*/packages/**"]);
        expect(result.workspaces.catalog).toEqual(typesec.workspaces.catalog);
        expect(result.workspaces.catalogs.build).toEqual(typesec.workspaces.catalogs.build);
        expect(result.dependencies).toEqual({"@unit/cli": "workspace:*"});
        expect(result.devDependencies["@typesec/bootstrap"]).toBe("workspace:*");
        expect(await readlink(path.join(target, "cli"))).toBe("vendor/typesec/cli");
        expect(result.scripts.lint).toBe("oxlint --quiet");
        expect(result.scripts["typesec:api"]).toBe("typesec api --root vendor/typesec");
        expect(installed).toEqual([target]);
    });

    test.each([
        [
            "only obsolete instructions",
            "# Yarn\n/.yarn/**  linguist-vendored\n/.yarn/releases/* binary\n/.yarn/plugins/**/* binary\n/.pnp.* binary linguist-generated\n",
            null,
        ],
        [
            "custom rules and CRLF",
            "# custom\r\n*.txt text eol=lf\r\n/.pnp.*\tbinary linguist-generated\r\n",
            "# custom\r\n*.txt text eol=lf\r\n",
        ],
        ["modified obsolete rule", "/.yarn/** linguist-vendored -diff\n", "/.yarn/** linguist-vendored -diff\n"],
        ["unrelated comment-only file", "# owned by project\n", "# owned by project\n"],
        ["no final newline", "/.pnp.* binary linguist-generated\n*.txt text", "*.txt text"],
    ])("migrates obsolete file lines: %s", async (_name, current, expected) => {
        await writeManifest({name: "app"});
        await Bun.write(path.join(target, ".gitattributes"), current!);

        await sync({target, source, now});

        const file = Bun.file(path.join(target, ".gitattributes"));
        const backup = Bun.file(path.join(target, `.backup/${stamp}/.gitattributes`));

        if (expected === null) {
            expect(await file.exists()).toBeFalse();
        } else {
            expect(await file.text()).toBe(expected!);
        }

        if (current !== expected) {
            expect(await backup.text()).toBe(current!);
            expect(await read(".gitignore")).toContain("/.backup/");
        } else {
            expect(await backup.exists()).toBeFalse();
        }

        await sync({target, source, now});

        if (current !== expected) expect(await backup.text()).toBe(current!);

        expect(await file.exists()).toBe(expected !== null);
    });

    test("writes a package.json that passes the project's own format check", async () => {
        await writeManifest({name: "app"});

        await sync({target, source, now});

        const check = Bun.spawn(["bun", "fmt", "--check", "--no-script", "package.json"], {cwd: target});

        expect(await check.exited).toBe(0);
    });

    test("leaves symbolic links and their targets untouched during file migrations", async () => {
        await writeManifest({name: "app"});
        const original = "/.pnp.* binary linguist-generated\n";

        await Bun.write(path.join(target, "custom-attributes"), original);
        await symlink("custom-attributes", path.join(target, ".gitattributes"));

        await sync({target, source, now});

        expect((await lstat(path.join(target, ".gitattributes"))).isSymbolicLink()).toBeTrue();
        expect(await read("custom-attributes")).toBe(original);
        expect(await Bun.file(path.join(target, `.backup/${stamp}/.gitattributes`)).exists()).toBeFalse();
    });

    test("refuses to overwrite an existing migration backup before changing the original", async () => {
        await writeManifest({name: "app"});
        const original = "/.pnp.* binary linguist-generated\n";

        await Bun.write(path.join(target, ".gitattributes"), original);
        await Bun.write(path.join(target, `.backup/${stamp}/.gitattributes`), "earlier backup\n");

        await expect(sync({target, source, now})).rejects.toThrow("EEXIST");

        expect(await read(".gitattributes")).toBe(original);
        expect(await read(`.backup/${stamp}/.gitattributes`)).toBe("earlier backup\n");
    });

    test("merges VS Code settings without a prompt and backs up the original JSONC", async () => {
        await writeManifest({name: "app"});
        const current =
            '{ // project settings\n "editor.formatOnSave": false, "custom.setting": true, "[sql]": {"editor.tabSize": 4},\n}\n';

        await Bun.write(path.join(target, ".vscode/settings.json"), current);

        await sync({target, source, now});

        const settings = JSON.parse(await read(".vscode/settings.json"));

        expect(settings["editor.formatOnSave"]).toBeTrue();
        expect(settings["custom.setting"]).toBeTrue();
        expect(settings["[sql]"]).toEqual({"editor.tabSize": 4, "editor.defaultFormatter": "sqlfluff.vscode-sqlfluff"});
        expect(await read(`.backup/${stamp}/.vscode/settings.json`)).toBe(current);
        expect(await Bun.file(path.join(target, ".vscode/settings-deletions.json")).exists()).toBeFalse();

        const first = await read(".vscode/settings.json");

        await sync({target, source, now});

        expect(await read(".vscode/settings.json")).toBe(first);
        expect(await read(`.backup/${stamp}/.vscode/settings.json`)).toBe(current);
    });

    test("refuses a TypeSec checkout outside vendor/ before changing anything", async () => {
        await writeManifest({name: "app"});

        await expect(sync({target, source: checkout, now})).rejects.toThrow("has to sit in vendor/");

        expect(await Bun.file(path.join(target, "bunfig.toml")).exists()).toBeFalse();
        expect(await manifest()).toEqual({name: "app"});
    });

    test("adds no typesec:api script to TypeSec itself", async () => {
        await writeManifest({name: "typesec", workspaces: {packages: ["packages/*"]}});

        await sync({target, source: target, now});

        expect((await manifest()).scripts["typesec:api"]).toBeUndefined();
        expect(await Bun.file(path.join(target, "AGENTS.md")).exists()).toBeFalse();
        expect(await Bun.file(path.join(target, "CLAUDE.md")).exists()).toBeFalse();
    });

    test("fails without a package.json", async () => {
        await expect(sync({target, source})).rejects.toThrow("No package.json");
    });

    test("keeps a differing file when the prompt declines", async () => {
        await writeManifest({name: "app"});
        await Bun.write(path.join(target, "bunfig.toml"), "[install]\n");
        const answers = prompt(false);

        await sync({target, source, now, prompt: answers});

        expect(answers.asked).toContain("bunfig.toml");
        expect(await read("bunfig.toml")).toBe("[install]\n");
        expect(await Bun.file(path.join(target, ".backup")).exists()).toBeFalse();
    });

    test("backs up a replaced file and ignores the backups", async () => {
        await writeManifest({name: "app"});
        await Bun.write(path.join(target, "bunfig.toml"), "[install]\n");
        await Bun.write(path.join(target, ".gitignore"), "dist/");

        await sync({target, source, now, prompt: prompt(true)});

        expect(await read(`.backup/${stamp}/bunfig.toml`)).toBe("[install]\n");
        expect(await read("bunfig.toml")).toBe(await Bun.file(path.join(template, "bunfig.toml")).text());
        expect(await read(".gitignore")).toContain("/.backup/");
        expect(await readdir(path.join(target, ".backup", stamp))).toContain(".gitignore");
    });

    test("keeps differing files and scripts without a prompt", async () => {
        await writeManifest({name: "app", scripts: {lint: "eslint ."}});
        await Bun.write(path.join(target, "bunfig.toml"), "[install]\n");

        await sync({target, source, now});

        expect((await manifest()).scripts.lint).toBe("eslint .");
        expect(await read("bunfig.toml")).toBe("[install]\n");
    });

    test("replaces every later script after replace all", async () => {
        await writeManifest({name: "app", scripts: {check: "tsc", test: "jest", lint: "eslint ."}});
        const answers = prompt(false, ["keep", "all"]);

        await sync({target, source, now, prompt: answers});

        const {scripts} = await manifest();

        expect(answers.asked.filter((name) => !name.includes("."))).toEqual(["check", "test"]);
        expect(scripts.check).toBe("tsc");
        expect(scripts.test).toBe("bun test");
        expect(scripts.lint).toBe("oxlint --quiet");
    });

    test("leaves pinned catalog entries and an up-to-date package.json alone", async () => {
        await writeManifest({name: "app"});
        await sync({target, source, now});
        const logs: string[] = [];
        const first = await manifest();

        first.workspaces.catalog.zod = "3.0.0";
        await Bun.write(path.join(target, "package.json"), JSON.stringify(first));
        const written = await read("package.json");

        await sync({target, source, now, log: (line) => logs.push(line)});

        expect(await read("package.json")).toBe(written);
        expect(logs.some((line) => line.startsWith("catalog: kept zod@3.0.0"))).toBeTrue();
    });
});

describe("unit command", () => {
    test("moves the package from devDependencies for production installs", async () => {
        await writeManifest({name: "app", devDependencies: {"@unit/cli": "workspace:*"}});

        await sync({target, source, now});

        const {dependencies, devDependencies} = await manifest();

        expect(dependencies).toEqual({"@unit/cli": "workspace:*"});
        expect(devDependencies).not.toHaveProperty("@unit/cli");
    });

    test("links cli once", async () => {
        const logs: string[] = [];
        const options = {target, source, now, log: (line: string) => logs.push(line)};

        await writeManifest({name: "app"});
        await sync(options);

        expect(logs).toContain("cli: linked to vendor/typesec/cli");

        logs.length = 0;

        await sync(options);

        expect(logs).toEqual([]);
    });

    test("warns and keeps the project directory cli", async () => {
        const logs: string[] = [];

        await writeManifest({name: "app"});
        await Bun.write(path.join(target, "cli/own.mts"), "custom");

        await sync({target, source, now, log: (line) => logs.push(line)});

        expect(await readdir(path.join(target, "cli"))).toEqual(["own.mts"]);
        expect(logs).toContain("warning: cli already exists, expected a link to vendor/typesec/cli, kept");
    });

    test("warns and keeps a link to another path", async () => {
        const logs: string[] = [];

        await writeManifest({name: "app"});
        await symlink("tools", path.join(target, "cli"), "dir");

        await sync({target, source, now, log: (line) => logs.push(line)});

        expect(await readlink(path.join(target, "cli"))).toBe("tools");
        expect(logs).toContain("warning: cli already exists, expected a link to vendor/typesec/cli, kept");
    });

    test("does not link cli in TypeSec itself", async () => {
        await sync({target: source, source, now});

        expect(await readdir(source)).not.toContain("cli");
    });
});

describe("agent instructions", () => {
    beforeEach(async () => {
        await cp(path.join(checkout, ".agents/skills"), path.join(source, ".agents/skills"), {recursive: true});
        await cp(path.join(checkout, ".agents/rules.md"), path.join(source, ".agents/rules.md"));
        await writeManifest({name: "app"});
    });

    test("links the original skills in TypeSec and keeps a second sync silent", async () => {
        const logs: string[] = [];
        const options = {target: source, source, now, log: (line: string) => logs.push(line)};
        const link = path.join(source, ".claude/skills");

        await sync(options);

        expect(await readlink(link)).toBe("../.agents/skills");
        expect(await Bun.file(path.join(link, "typesec-development/SKILL.md")).exists()).toBeTrue();
        expect(logs).toContain(".claude/skills: linked to ../.agents/skills");

        logs.length = 0;

        await sync(options);

        expect(logs).toEqual([]);
    });

    test.each(["absolute", "broken"])("warns and keeps the %s Claude skills link", async (kind) => {
        const logs: string[] = [];
        const link = path.join(source, ".claude/skills");
        const original = kind === "absolute" ? path.join(source, ".agents/skills") : "../missing";

        await mkdir(path.dirname(link));
        await symlink(original, link, "dir");

        await sync({target: source, source, now, prompt: prompt(true), log: (line) => logs.push(line)});

        expect(await readlink(link)).toBe(original);
        expect(logs.filter((line) => line.startsWith("warning:"))).toEqual([
            `warning: .claude/skills points to ${original}, expected ../.agents/skills, kept`,
        ]);
    });

    test.each(["skills", "skills/local/SKILL.md"])("keeps local content at .claude/%s in TypeSec", async (file) => {
        const logs: string[] = [];
        const local = Bun.file(path.join(source, ".claude", file));

        await Bun.write(local, "custom");

        await sync({target: source, source, now, log: (line) => logs.push(line)});

        expect(await local.text()).toBe("custom");
        expect(logs).toContain("warning: .claude/skills already exists, expected a link to ../.agents/skills, kept");
    });

    test("does not create a link through a symbolic .claude directory", async () => {
        const logs: string[] = [];

        await symlink(target, path.join(source, ".claude"), "dir");

        await sync({target: source, source, now, log: (line) => logs.push(line)});

        expect(await readdir(target)).not.toContain("skills");
        expect(logs).toContain("warning: .claude is a symbolic link or incompatible path, kept");
    });

    test("syncs shared skill entries only once in a project with the correct link", async () => {
        const logs: string[] = [];
        const options = {target, source, now, log: (line: string) => logs.push(line)};

        await mkdir(path.join(target, ".claude"));
        await symlink("../.agents/skills", path.join(target, ".claude/skills"), "dir");

        await sync(options);

        expect(await read(".claude/skills/typesec-development/SKILL.md")).toContain("vendor/typesec/");
        expect(logs.some((line) => line.includes(".claude/skills"))).toBeFalse();

        logs.length = 0;

        await sync(options);

        expect(logs).toEqual([]);
    });

    test("warns once and skips Claude entries when a project links to another directory", async () => {
        const logs: string[] = [];
        const link = path.join(target, ".claude/skills");

        await mkdir(path.dirname(link));
        await mkdir(path.join(target, "custom"));
        await symlink("../custom", link, "dir");

        await sync({target, source, now, log: (line) => logs.push(line)});

        expect(await readlink(link)).toBe("../custom");
        expect(await readdir(path.join(target, "custom"))).toEqual([]);
        expect(await read(".agents/skills/typesec-development/SKILL.md")).toContain("vendor/typesec/");
        expect(logs.filter((line) => line.startsWith("warning:"))).toHaveLength(1);
        expect(logs.at(-1)).toEndWith("skipped instructions: .claude/skills");
    });

    test("links every skill to its canonical instructions and discovers new skills on update", async () => {
        const custom = path.join(target, "vendor", "framework");
        await cp(source, custom, {recursive: true});

        await sync({target, source: custom, now});

        expect(await read("AGENTS.md")).toContain("](vendor/framework/.agents/rules.md)");
        expect(await read("CLAUDE.md")).toContain("@vendor/framework/.agents/rules.md");
        expect((await lstat(path.join(target, ".claude/skills"))).isDirectory()).toBeTrue();

        const added = ".agents/skills/typesec-extra/SKILL.md";
        await Bun.write(
            path.join(custom, added),
            '---\nname: typesec-extra\ndescription: "Test: extra"\n---\n\nOnly upstream.\n',
        );

        await sync({target, source: custom, now});

        for (const file of new Bun.Glob(".agents/skills/*/SKILL.md").scanSync({cwd: custom, dot: true})) {
            const original = await Bun.file(path.join(custom, file)).text();
            const metadata = (text: string) =>
                Bun.YAML.parse(text.split("---")[1]!) as {name: string; description: string};

            const {name, description} = metadata(original);

            for (const entry of [file, `.claude/skills/${name}/SKILL.md`]) {
                const local = await read(entry);
                const links = [...local.matchAll(/\]\((.*?)\)/g)].map((match) =>
                    path.resolve(target, path.dirname(entry), match[1]!),
                );

                expect(metadata(local)).toEqual({name, description});
                expect(links).toEqual([path.join(custom, ".agents/rules.md"), path.join(custom, file)]);
                expect(local).not.toContain("Only upstream.");
            }
        }

        const logs: string[] = [];
        await sync({target, source: custom, now, log: (line) => logs.push(line)});

        expect(logs).toEqual([]);
    });

    test("rejects invalid skill metadata before writing any instructions", async () => {
        const file = ".agents/skills/typesec-extra/SKILL.md";
        await Bun.write(path.join(source, file), "---\nname: another-name\ndescription: Test\n---\n");

        await expect(sync({target, source, now})).rejects.toThrow(file);
        expect(await Bun.file(path.join(target, "AGENTS.md")).exists()).toBeFalse();
    });

    test("shows only the insertion, preserves surrounding text and backs up approved edits", async () => {
        const original = "# Local\r\n\r\nProject rules.\r\n";
        await Bun.write(path.join(target, "AGENTS.md"), original);
        const diffs: string[] = [];
        const answers = {
            ...prompt(true),
            async replaceFile(_file: string, diff: string) {
                diffs.push(diff);
                return true;
            },
        };

        await sync({target, source, now, prompt: answers});

        const inserted = await read("AGENTS.md");

        expect(diffs[0]).toContain("+ <!-- typesec:start -->");
        expect(diffs[0]).not.toContain("- Project rules.");
        expect(inserted.startsWith(original + "\r\n")).toBeTrue();
        expect(await read(`.backup/${stamp}/AGENTS.md`)).toBe(original);

        const after = "\r\nKeep this too.\r\n";
        await Bun.write(path.join(target, "AGENTS.md"), inserted.replace("vendor/typesec", "vendor/old") + after);

        await sync({target, source, now: new Date(now.getTime() + 1), prompt: answers});

        expect(await read("AGENTS.md")).toBe(inserted + after);
    });

    test("keeps unapproved changes and reports incomplete installation", async () => {
        const skill = ".agents/skills/typesec-jsdoc/SKILL.md";
        const claude = ".claude/skills/typesec-jsdoc/SKILL.md";
        const local = ".agents/skills/local/SKILL.md";

        for (const file of ["AGENTS.md", "CLAUDE.md", skill, claude, local]) {
            await Bun.write(path.join(target, file), "local");
        }

        for (const answers of [undefined, prompt(false)]) {
            const logs: string[] = [];

            await sync({target, source, now, prompt: answers, log: (line) => logs.push(line)});

            expect(logs.at(-1)).toContain(`AGENTS.md, CLAUDE.md, ${skill}, ${claude}`);
            expect(await read("AGENTS.md")).toBe("local");
            expect(await read("CLAUDE.md")).toBe("local");
            expect(await read(skill)).toBe("local");
            expect(await read(claude)).toBe("local");
        }

        await sync({target, source, now, prompt: prompt(true)});

        expect(await read(local)).toBe("local");
        expect(await read(`.backup/${stamp}/${skill}`)).toBe("local");
        expect(await read(skill)).toContain("vendor/typesec/");
        expect(await read(`.backup/${stamp}/${claude}`)).toBe("local");
        expect(await read(claude)).toContain("vendor/typesec/.agents/skills/");
    });

    test("leaves broken blocks and symbolic links untouched", async () => {
        const broken = "<!-- typesec:start -->\nkeep";
        await Bun.write(path.join(target, "AGENTS.md"), broken);
        await symlink("AGENTS.md", path.join(target, "CLAUDE.md"));
        await symlink("vendor/typesec/.agents", path.join(target, ".agents"));
        const answers = prompt(true);
        const logs: string[] = [];

        await sync({target, source, now, prompt: answers, log: (line) => logs.push(line)});

        expect(answers.asked).toEqual([]);
        expect(await read("AGENTS.md")).toBe(broken);
        expect((await lstat(path.join(target, "CLAUDE.md"))).isSymbolicLink()).toBeTrue();
        expect(logs.at(-1)).toContain("AGENTS.md, CLAUDE.md, .agents/skills/");
    });
});
