import path from "node:path";

import {Glob} from "bun";

import {extract, type FileSurface, type RawSymbol} from "./extract.mjs";
import type {PackageEntry, ProjectIndex, SymbolEntry} from "./interfaces.mjs";
import {findRoot, readWorkspace, type WorkspacePackage} from "./workspace.mjs";

/** The source module and local name for a public export. */
type Origin = {
    file: string;
    local: string;
};

/** The file extensions for package source files. */
const sourceExtensions = [".mts", ".tsx"];

const sourceGlob = new Glob("src/**/*.{mts,tsx}");

/**
 * Builds the API index for a TypeSec project.
 * You can start in any directory in the project.
 * The index follows exports and re-exports to find the public import path for each symbol.
 * If no entry point exposes a symbol, its import path is `null`.
 *
 * @category tooling
 */
export async function indexProject(start: string): Promise<ProjectIndex> {
    const root = await findRoot(start);
    const workspace = await readWorkspace(root);
    const files = new Map<string, FileSurface>();
    const symbols: SymbolEntry[] = [];
    const packages: PackageEntry[] = [];

    for (const entry of workspace) {
        for (const file of await sourcesOf(entry)) {
            files.set(file, extract(file, await Bun.file(file).text()));
        }
    }

    for (const entry of workspace) {
        const imports = publicNames(entry, files);
        const own = symbolsOf(entry, files, imports, root);

        symbols.push(...own);
        packages.push({
            name: entry.name,
            dir: entry.relative,
            entries: [...entry.entries.keys()].sort(),
            dependencies: entry.dependencies.sort(),
            symbols: own.length,
            documented: own.filter((symbol) => symbol.description).length,
            internal: own.filter((symbol) => symbol.import === null).length,
        });
    }

    return {root, packages, symbols};
}

async function sourcesOf(entry: WorkspacePackage): Promise<string[]> {
    const files: string[] = [];

    for await (const relative of sourceGlob.scan({cwd: entry.dir})) {
        if (/\.test\.(mts|tsx)$/.test(relative)) continue;
        if (relative.split("/").includes("test")) continue;

        files.push(path.resolve(entry.dir, relative));
    }

    return files.sort();
}

/** Finds the public import path for each declaration that callers can access. */
function publicNames(entry: WorkspacePackage, files: Map<string, FileSurface>): Map<string, string> {
    const imports = new Map<string, string>();

    for (const [subpath, file] of entry.entries) {
        const specifier = subpath === "." ? entry.name : `${entry.name}${subpath.slice(1)}`;

        for (const origin of reachable(file, files, new Set()).values()) {
            const key = keyOf(origin);
            const known = imports.get(key);
            if (!known || preferable(specifier, known, entry.name)) imports.set(key, specifier);
        }
    }

    return imports;
}

/**
 * Gives a module path priority over the package root. For example, the index selects `@typesec/the/fn` when
 * `@typesec/the` also exports the symbol.
 */
function preferable(candidate: string, known: string, root: string): boolean {
    if (known === root && candidate !== root) return true;
    if (candidate === root) return false;

    return candidate.length < known.length;
}

/**
 * Finds the original declaration for each export and re-export. The `visiting` set prevents cycles. The
 * function removes a module from the set after each visit. A different branch can then find the same module
 * and its named exports.
 */
function reachable(file: string, files: Map<string, FileSurface>, visiting: Set<string>): Map<string, Origin> {
    const names = new Map<string, Origin>();
    const surface = files.get(file);
    if (!surface || visiting.has(file)) return names;

    visiting.add(file);

    for (const [local, exported] of surface.exported) {
        names.set(exported, {file, local});
    }

    for (const reexport of surface.reexports) {
        const target = resolveSpecifier(file, reexport.source, files);
        if (!target) continue;

        const exposed = reachable(target, files, visiting);
        if (reexport.names === "*") {
            for (const [name, origin] of exposed) {
                names.set(name, origin);
            }

            continue;
        }

        for (const {local, exported} of reexport.names) {
            const origin = exposed.get(local);
            if (origin) names.set(exported, origin);
        }
    }

    visiting.delete(file);

    return names;
}

/**
 * Finds the source file for a relative import. The function tries the source extensions in place of the
 * compiled extension. If the path has no extension, the function also checks for a directory.
 */
function resolveSpecifier(from: string, specifier: string, files: Map<string, FileSurface>): string | null {
    if (!specifier.startsWith(".")) return null;

    const base = path.resolve(path.dirname(from), specifier);
    const stem = base.replace(/\.(mjs|js|jsx)$/, "");
    const candidates = [
        base,
        ...sourceExtensions.map((extension) => `${stem}${extension}`),
        ...sourceExtensions.map((extension) => path.join(base, `index${extension}`)),
    ];

    return candidates.find((candidate) => files.has(candidate)) ?? null;
}

function symbolsOf(
    entry: WorkspacePackage,
    files: Map<string, FileSurface>,
    imports: Map<string, string>,
    root: string,
): SymbolEntry[] {
    const symbols: SymbolEntry[] = [];

    for (const [file, surface] of files) {
        if (!file.startsWith(`${entry.dir}${path.sep}`)) continue;

        const relative = path.relative(root, file);

        for (const local of surface.exported.keys()) {
            const specifier = imports.get(keyOf({file, local})) ?? null;

            for (const symbol of surface.declared.get(local) ?? []) {
                symbols.push(toEntry(symbol, entry.name, specifier, relative));
            }
        }
    }

    return symbols;
}

function toEntry(symbol: RawSymbol, pkg: string, specifier: string | null, file: string): SymbolEntry {
    return {
        id: `${specifier ?? file}#${symbol.qualified}`,
        name: symbol.name,
        qualified: symbol.qualified,
        kind: symbol.kind,
        package: pkg,
        import: specifier,
        file,
        line: symbol.line,
        signature: symbol.signature,
        ...symbol.doc,
    };
}

function keyOf(origin: Origin): string {
    return `${origin.file}#${origin.local}`;
}
