import path from "node:path";

/**
 * A workspace package and the files for its public entry points.
 *
 * @category tooling
 */
export type WorkspacePackage = {
    name: string;
    /** Absolute path to the package directory. */
    dir: string;
    /** Package directory relative to the project root. */
    relative: string;
    /** The absolute file path for each public entry point, such as `.` or `./array`. */
    entries: Map<string, string>;
    dependencies: string[];
};

/**
 * Finds the nearest directory that contains `packages/tsconfig.json`.
 * The search starts at `start` and continues through the parent directories.
 * If TypeSec is a submodule, use `--root` to specify its directory.
 *
 * @category tooling
 */
export async function findRoot(start: string): Promise<string> {
    let dir = path.resolve(start);

    for (;;) {
        if (await Bun.file(path.join(dir, "packages", "tsconfig.json")).exists()) {
            return dir;
        }

        const parent = path.dirname(dir);
        if (parent === dir) {
            throw new Error(
                `No TypeSec project at or above ${start}: expected packages/tsconfig.json.\n` +
                    `Pass --root <path> to point at a checkout, such as a git submodule.`,
            );
        }

        dir = parent;
    }
}

/**
 * Reads the project references in `packages/tsconfig.json`.
 * Only packages in this list enter the index.
 *
 * @category tooling
 */
export async function readWorkspace(root: string): Promise<WorkspacePackage[]> {
    const references = await readReferences(path.join(root, "packages", "tsconfig.json"));
    const packages: WorkspacePackage[] = [];

    for (const reference of references) {
        const dir = path.resolve(root, "packages", reference);
        const manifest = await readManifest(path.join(dir, "package.json"));
        if (!manifest) continue;
        if (typeof manifest.name !== "string" || !manifest.name.trim()) {
            throw new Error(`${dir}/package.json requires a name`);
        }

        packages.push({
            name: manifest.name,
            dir,
            relative: path.relative(root, dir),
            entries: entriesOf(manifest.exports, dir),
            dependencies: Object.keys(manifest.dependencies ?? {}),
        });
    }

    return packages.sort((a, b) => a.name.localeCompare(b.name));
}

type Manifest = {
    name: string;
    exports?: Record<string, unknown>;
    dependencies?: Record<string, string>;
};

async function readReferences(file: string): Promise<string[]> {
    const source = await Bun.file(file).text();

    // A tsconfig may carry comments and trailing commas; JSON.parse may not.
    const config = parseConfig(source, file) as {references?: {path: string}[]};

    return (config.references ?? []).map((reference) => reference.path.replace(/^\.\//, ""));
}

function parseConfig(source: string, file: string): unknown {
    const stripped = source
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:"'\\])\/\/.*$/gm, "$1")
        .replace(/,(\s*[}\]])/g, "$1");

    try {
        return JSON.parse(stripped);
    } catch (reason) {
        throw new Error(`Cannot read ${file}: ${reason instanceof Error ? reason.message : reason}`);
    }
}

async function readManifest(file: string): Promise<Manifest | null> {
    const manifest = Bun.file(file);

    return (await manifest.exists()) ? ((await manifest.json()) as Manifest) : null;
}

/** Maps public entry points to absolute file paths. Only import conditions apply. */
function entriesOf(exports: Record<string, unknown> | undefined, dir: string): Map<string, string> {
    const entries = new Map<string, string>();

    for (const [subpath, target] of Object.entries(exports ?? {})) {
        const file = resolveTarget(target);
        if (file) entries.set(subpath, path.resolve(dir, file));
    }

    return entries;
}

function resolveTarget(target: unknown): string | null {
    if (typeof target === "string") return target;
    if (typeof target !== "object" || target === null) return null;

    const conditions = target as Record<string, unknown>;

    return resolveTarget(conditions["import"] ?? conditions["default"] ?? null);
}
