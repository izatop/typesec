import {existsSync} from "node:fs";
import {mkdir, rename} from "node:fs/promises";
import path from "node:path";

import {findRoot} from "../api/workspace.mjs";
import {agentInstructions, canWriteInstruction, syncClaudeSkills, syncCli} from "./agents.mjs";
import {unifiedDiff} from "./diff.mjs";
import {migrateFiles} from "./migrations.mjs";
import {mergeVscodeSettings} from "./vscode.mjs";

/**
 * The response to a script conflict.
 * You can keep the script, replace it or replace all remaining conflicts.
 *
 * @category tooling
 */
export type ScriptChoice = "keep" | "replace" | "all";

/**
 * Requests approval for changes to existing files and scripts.
 * Without a prompt, `sync` keeps local changes except for automatic settings updates and file migrations.
 *
 * @category tooling
 */
export type SyncPrompt = {
    /** Shows the differences between the local file and the template. A `true` response permits replacement. */
    replaceFile(file: string, diff: string): Promise<boolean>;
    replaceScript(name: string, current: string, proposed: string): Promise<ScriptChoice>;
    /** A `true` response removes the obsolete script. The `replacement` field identifies the new script. */
    removeScript(name: string, current: string, replacement: string): Promise<boolean>;
    /**
     * A `true` response removes the obsolete package and its catalog entries. The `replacement` field
     * identifies the new package.
     */
    removeDependency(name: string, replacement: string): Promise<boolean>;
};

/**
 * The target directory and the options for user interaction during synchronization.
 *
 * @category tooling
 */
export type SyncOptions = {
    /** The project directory that contains the root `package.json`. */
    target: string;
    /**
     * The TypeSec checkout that supplies the catalog. By default, this module identifies the checkout. Use the
     * project itself or a checkout in the `vendor/` directory of the project.
     */
    source?: string;
    /** Prepare a new project or use its vendored TypeSec when the CLI receives --target. */
    initialize?: boolean;
    prompt?: SyncPrompt;
    /**
     * Runs after the update to `package.json`. The CLI uses `bun install`. Omit this callback to skip
     * installation.
     */
    install?: (target: string) => Promise<void>;
    log?: (line: string) => void;
    /** Supplies the backup directory name. The default is the current time. */
    now?: Date;
};

type Catalog = Record<string, string>;

type Manifest = {
    workspaces?: string[] | {packages?: string[]; catalog?: Catalog; catalogs?: Record<string, Catalog>};
    catalog?: Catalog;
    catalogs?: Record<string, Catalog>;
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    [key: string]: unknown;
};

const TEMPLATE = path.resolve(import.meta.dir, "../files");

const BACKUP = ".backup";

/** The workspace pattern for packages at any depth in `vendor/`. */
const VENDOR = "vendor/*/packages/**";

const SCRIPTS: Record<string, string> = {
    check: "bun check -b -p packages",
    "check:tsc": "bun tsc -b packages",
    "check:tsc:watch": "bun tsc -b packages -w",
    test: "bun test",
    "test:integration": "bun test --path-ignore-patterns 'vendor/**' .integration.test.",
    "test:watch": "bun --watch test",
    "test:coverage": "bun test --coverage --coverage-reporter=text --coverage-reporter=lcov",
    audit: "bun audit --audit-level=high",
    lint: "oxlint --quiet",
    "fmt:check": "bun fmt --check",
    sync: "bun typesec sync",
    up: "bun update -ri --latest",
};

const DEPENDENCIES: Record<string, string> = {
    "@unit/cli": "workspace:*",
};

const DEV_DEPENDENCIES: Record<string, string> = {
    "@types/bun": "catalog:",
    "@typesec/bootstrap": "workspace:*",
    oxlint: "catalog:build",
    typescript: "catalog:build",
};

/** Obsolete scripts and their replacements. */
const OBSOLETE_SCRIPTS: Record<string, string> = {
    "check:watch": "check:tsc:watch",
};

/** Obsolete development dependencies and their replacements. */
const OBSOLETE_DEPENDENCIES: Record<string, string> = {
    "@typescript/native-preview": "typescript",
};

/**
 * Updates the TypeSec configuration of a project.
 * The command adds missing files, catalog entries, workspace patterns, dependencies and scripts.
 * It keeps existing version pins.
 *
 * The command requests approval before it replaces a local file or script.
 * It also requests approval to remove obsolete scripts and development dependencies.
 * It moves each file that it replaces to `.backup/<time>/`.
 *
 * In TypeSec itself, the command links `.claude/skills` to `../.agents/skills`.
 * In consuming projects, it adds TypeSec instructions and skill entry points and links `cli` to the TypeSec commands.
 * It keeps conflicting Claude skill links and reports a warning.
 * Changes to existing instruction files require approval.
 * The command updates VS Code settings automatically.
 * Template values have priority and the command removes obsolete keys.
 * Automatic migrations remove known obsolete lines and make backups of files before changes or deletion.
 *
 * @category tooling
 */
export async function sync(options: SyncOptions): Promise<void> {
    const target = path.resolve(options.target);
    let source = options.source ?? (await findRoot(import.meta.dir));
    const log = options.log ?? (() => {});
    const manifestFile = Bun.file(path.join(target, "package.json"));
    const exists = await manifestFile.exists();

    if (!exists && !options.initialize) {
        throw new Error(`No package.json in ${target}: run sync from the project root.`);
    }

    const manifest: Manifest = exists ? await manifestFile.json() : {name: path.basename(target), private: true};
    let submodule = path.relative(target, source).split(path.sep).join("/");

    if (options.initialize && (submodule === ".." || submodule.startsWith("../"))) {
        source = await prepareVendor(target);
        submodule = path.relative(target, source).split(path.sep).join("/");
    }

    if (submodule !== "" && !/^vendor\/[^/]+$/.test(submodule)) {
        throw new Error(
            `TypeSec has to sit in vendor/ of the project, such as vendor/typesec, not in ${submodule}.\n` +
                `Move the submodule there and run sync again.`,
        );
    }

    if (submodule !== "") await syncCli(target, submodule, log);

    const claude = await syncClaudeSkills(target, submodule === "", log);
    const instructions = await agentInstructions(source, submodule, claude === "separate");
    const skipped = await syncFiles(target, options.now ?? new Date(), options.prompt, log, instructions);

    if (claude === "skipped") skipped.push(".claude/skills");

    const before = JSON.stringify(manifest);
    const typesec: Manifest = await Bun.file(path.join(source, "package.json")).json();

    syncWorkspaces(manifest, log);
    syncCatalogs(manifest, typesec, log);
    await removeDependencies(manifest, options.prompt, log);
    syncDependencies(manifest, log);
    await removeScripts(manifest, options.prompt, log);
    await syncScripts(manifest, scriptsFor(submodule), options.prompt, log);

    if (JSON.stringify(manifest) !== before) {
        await Bun.write(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
        await format(target, log);
        log("package.json: updated");
    }

    if (skipped.length) log(`TypeSec standard incomplete. Review skipped instructions: ${skipped.join(", ")}`);

    await options.install?.(target);
}

/** Finds the target checkout or registers the standard submodule on first use. */
async function prepareVendor(target: string): Promise<string> {
    await mkdir(target, {recursive: true});
    for await (const file of new Bun.Glob("vendor/*/packages/bootstrap/package.json").scan({cwd: target})) {
        const bootstrap = await Bun.file(path.join(target, file)).json();
        if (bootstrap.name === "@typesec/bootstrap") return path.resolve(target, file, "../../..");
    }

    const git = async (...args: string[]) => {
        const result = await Bun.$`git ${args}`.cwd(target).quiet().nothrow();
        if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim() || `git ${args[0]} failed`);

        return result;
    };
    if (!existsSync(path.join(target, ".git"))) await git("init");

    const location = "vendor/typesec";
    const entry = await git("ls-files", "--stage", "--", location);
    if (entry.text().startsWith("160000 ")) {
        await git("submodule", "update", "--init", "--", location);
    } else {
        await git("submodule", "add", "https://github.com/izatop/typesec.git", location);
    }

    return path.join(target, location);
}

async function syncFiles(
    target: string,
    now: Date,
    prompt: SyncPrompt | undefined,
    log: (line: string) => void,
    instructions: Awaited<ReturnType<typeof agentInstructions>>,
) {
    const backup = path.join(target, BACKUP, now.toISOString().replace(/[:.]/g, "-"));
    let backedUp = false;

    const skipped: string[] = [];
    const templates = new Bun.Glob("**/*").scanSync({cwd: TEMPLATE, dot: true});

    for (const file of [...templates, ...instructions.keys()]) {
        if (file === ".vscode/settings-deletions.json") continue;

        const instruction = instructions.get(file);

        if (instruction && !(await canWriteInstruction(target, file))) {
            log(`${file}: symbolic link or incompatible path, kept`);
            skipped.push(file);
            continue;
        }

        const existing = Bun.file(path.join(target, file));
        const exists = await existing.exists();
        const current = exists ? await existing.text() : "";
        let template = instruction ? instruction(current) : await Bun.file(path.join(TEMPLATE, file)).text();

        if (template === undefined) {
            log(`${file}: invalid TypeSec markers, kept`);
            skipped.push(file);
            continue;
        }

        const settings = file === ".vscode/settings.json";

        if (settings) {
            const deletions = await Bun.file(path.join(TEMPLATE, ".vscode/settings-deletions.json")).text();

            template = mergeVscodeSettings(exists ? current : "{}", template, deletions);
        }

        if (!exists) {
            await Bun.write(existing, template);
            log(`${file}: created`);
            continue;
        }

        if (current === template) continue;

        if (!settings) {
            const diff = unifiedDiff(current, template, [`project/${file}`, `typesec/${file}`]);

            if (!(await prompt?.replaceFile(file, diff))) {
                if (instruction) skipped.push(file);

                log(`${file}: differs from the template, kept`);
                continue;
            }
        }

        await mkdir(path.dirname(path.join(backup, file)), {recursive: true});
        await rename(path.join(target, file), path.join(backup, file));
        await Bun.write(path.join(target, file), template);
        backedUp = true;
        log(
            `${file}: ${settings ? "merged" : "replaced"}, previous version in ${path.relative(target, path.join(backup, file))}`,
        );
    }

    const migrated = await migrateFiles(target, backup, log);

    if (backedUp || migrated) await ignoreBackups(target, log);

    return skipped;
}

/** Excludes `.backup/` from Git even if the project keeps its own `.gitignore`. */
async function ignoreBackups(target: string, log: (line: string) => void) {
    const file = Bun.file(path.join(target, ".gitignore"));
    const current = (await file.exists()) ? await file.text() : "";
    const entries = current.split("\n").map((line) => line.trim());

    if (entries.some((line) => [BACKUP, `${BACKUP}/`, `/${BACKUP}`, `/${BACKUP}/`].includes(line))) return;

    const separator = current === "" || current.endsWith("\n") ? "" : "\n";
    await Bun.write(file, `${current}${separator}/${BACKUP}/\n`);
    log(`.gitignore: added /${BACKUP}/`);
}

/** Converts the workspace array to an object when the configuration needs more entries. */
function workspacesOf(manifest: Manifest): Exclude<Manifest["workspaces"], string[] | undefined> {
    if (Array.isArray(manifest.workspaces) || !manifest.workspaces) {
        manifest.workspaces = {packages: manifest.workspaces ?? []};
    }

    return manifest.workspaces;
}

/**
 * Formats `package.json` for the project check `fmt:check`. The formatter also puts new keys in the correct
 * order.
 */
async function format(target: string, log: (line: string) => void) {
    const proc = Bun.spawn(["bun", "fmt", "--no-script", "package.json"], {
        cwd: target,
        stdout: "ignore",
        stderr: "ignore",
    });

    if ((await proc.exited) !== 0) log("package.json: bun fmt could not format it");
}

/**
 * Selects the project scripts. The command `typesec api` searches the project. If the project has a TypeSec
 * submodule, `typesec:api` searches the submodule.
 */
function scriptsFor(submodule: string): Record<string, string> {
    return submodule === "" ? SCRIPTS : {...SCRIPTS, "typesec:api": `typesec api --root ${submodule}`};
}

/** Adds all submodule packages in `vendor/` to the project workspaces, including TypeSec packages. */
function syncWorkspaces(manifest: Manifest, log: (line: string) => void) {
    const listed = Array.isArray(manifest.workspaces) ? manifest.workspaces : manifest.workspaces?.packages;
    if (listed?.includes(VENDOR)) return;

    const workspaces = workspacesOf(manifest);
    workspaces.packages = [...(workspaces.packages ?? []), VENDOR];
    log(`workspaces: added ${VENDOR}`);
}

/** Resolves `catalog:` dependencies of TypeSec packages against the project catalog. */
function syncCatalogs(manifest: Manifest, typesec: Manifest, log: (line: string) => void) {
    const from = typesec.workspaces && !Array.isArray(typesec.workspaces) ? typesec.workspaces : {};
    const own = () => (Array.isArray(manifest.workspaces) ? undefined : manifest.workspaces);

    const missing = missingEntries("catalog", from.catalog, own()?.catalog, manifest.catalog, log);
    if (missing) {
        const workspaces = workspacesOf(manifest);
        workspaces.catalog = {...workspaces.catalog, ...missing};
    }

    for (const [name, catalog] of Object.entries(from.catalogs ?? {})) {
        const added = missingEntries(
            `catalogs.${name}`,
            catalog,
            own()?.catalogs?.[name],
            manifest.catalogs?.[name],
            log,
        );
        if (!added) continue;

        const workspaces = workspacesOf(manifest);
        workspaces.catalogs = {...workspaces.catalogs, [name]: {...workspaces.catalogs?.[name], ...added}};
    }
}

/** Adds missing entries from the TypeSec catalog. Existing version pins stay unchanged. */
function missingEntries(
    label: string,
    typesec: Catalog | undefined,
    own: Catalog | undefined,
    topLevel: Catalog | undefined,
    log: (line: string) => void,
): Catalog | undefined {
    const missing: Catalog = {};

    for (const [name, version] of Object.entries(typesec ?? {})) {
        const pinned = own?.[name] ?? topLevel?.[name];

        if (pinned === undefined) {
            missing[name] = version;
            log(`${label}: added ${name}@${version}`);
        } else if (pinned !== version) {
            log(`${label}: kept ${name}@${pinned}, TypeSec uses ${version}`);
        }
    }

    return Object.keys(missing).length > 0 ? missing : undefined;
}

/** All catalogs in the manifest, at the top level and under `workspaces`. */
function catalogsOf(manifest: Manifest): Catalog[] {
    const workspaces = Array.isArray(manifest.workspaces) ? undefined : manifest.workspaces;
    const groups = [manifest.catalogs, workspaces?.catalogs].flatMap((catalogs) => Object.values(catalogs ?? {}));

    return [manifest.catalog, workspaces?.catalog, ...groups].filter((catalog) => catalog !== undefined);
}

/** Requests approval to remove an obsolete development dependency and its catalog entries. */
async function removeDependencies(manifest: Manifest, prompt: SyncPrompt | undefined, log: (line: string) => void) {
    for (const [name, replacement] of Object.entries(OBSOLETE_DEPENDENCIES)) {
        const catalogs = catalogsOf(manifest).filter((catalog) => catalog[name] !== undefined);
        if (manifest.devDependencies?.[name] === undefined && catalogs.length === 0) continue;

        if (!(await prompt?.removeDependency(name, replacement))) {
            log(`devDependencies: kept ${name}, TypeSec replaced it with ${replacement}`);
            continue;
        }

        delete manifest.devDependencies?.[name];
        for (const catalog of catalogs) {
            delete catalog[name];
        }
        log(`devDependencies: removed ${name}, replaced by ${replacement}`);
    }
}

function syncDependencies(manifest: Manifest, log: (line: string) => void) {
    for (const [name, version] of Object.entries(DEPENDENCIES)) {
        if (manifest.dependencies?.[name] !== undefined) continue;

        // A production install skips `devDependencies`, but the project needs these packages there too.
        const current = manifest.devDependencies?.[name];

        delete manifest.devDependencies?.[name];
        manifest.dependencies = {...manifest.dependencies, [name]: current ?? version};
        log(`dependencies: ${current ? "moved" : "added"} ${name}@${current ?? version}`);
    }

    const dependencies = (manifest.devDependencies ??= {});

    for (const [name, version] of Object.entries(DEV_DEPENDENCIES)) {
        if (dependencies[name] !== undefined) continue;

        dependencies[name] = version;
        log(`devDependencies: added ${name}@${version}`);
    }
}

/** Shows the local script and requests approval to remove it. The project can have local changes. */
async function removeScripts(manifest: Manifest, prompt: SyncPrompt | undefined, log: (line: string) => void) {
    const scripts = manifest.scripts ?? {};

    for (const [name, replacement] of Object.entries(OBSOLETE_SCRIPTS)) {
        const current = scripts[name];
        if (current === undefined) continue;

        if (!(await prompt?.removeScript(name, current, replacement))) {
            log(`scripts: kept ${name} (${current}), TypeSec replaced it with ${replacement}`);
            continue;
        }

        delete scripts[name];
        log(`scripts: removed ${name}, replaced by ${replacement}`);
    }
}

async function syncScripts(
    manifest: Manifest,
    wanted: Record<string, string>,
    prompt: SyncPrompt | undefined,
    log: (line: string) => void,
) {
    const scripts = (manifest.scripts ??= {});
    let replaceAll = false;

    for (const [name, command] of Object.entries(wanted)) {
        const current = scripts[name];
        if (current === command) continue;

        if (current === undefined) {
            scripts[name] = command;
            log(`scripts: added ${name}`);
            continue;
        }

        const choice: ScriptChoice = replaceAll
            ? "all"
            : ((await prompt?.replaceScript(name, current, command)) ?? "keep");
        if (choice === "keep") {
            log(`scripts: kept ${name} (${current})`);
            continue;
        }

        replaceAll = choice === "all";
        scripts[name] = command;
        log(`scripts: replaced ${name}`);
    }
}
