import {assert, AssertionException, object} from "@typesec/the";

import {PathMetadata, type PathMetadataOptions} from "./PathMetadata.mts";

const METADATA = "@metadata";

/**
 * A module that `PathIndexer` found.
 *
 * @category indexer
 * @see PathIndexer.entries
 */
export type PathEntry = {
    /** The path relative to the indexed directory, with directory aliases and without the extension. */
    readonly path: string;
    /** The absolute path of the module. */
    readonly file: string;
};

/**
 * Finds the modules of a unit in a directory and its subdirectories.
 * To create an indexer for the current directory, call `index`.
 *
 * @category indexer
 * @see index
 */
export class PathIndexer {
    readonly #meta: ImportMeta;

    constructor(meta: ImportMeta) {
        this.#meta = meta;
    }

    /**
     * Returns the absolute path of the indexed directory.
     *
     * @category indexer
     */
    public get path(): string {
        return this.#meta.dir;
    }

    /**
     * Creates the settings of a subdirectory.
     * Export the result by default from the file `@metadata.mts` in that subdirectory.
     *
     * @category indexer
     * @example export default indexer.meta({alias: ".well-known"})
     */
    public meta(options: PathMetadataOptions): PathMetadata {
        return new PathMetadata(options);
    }

    /**
     * Finds the modules and applies the directory aliases.
     * The result does not include the module that created the indexer, `@metadata` files, type declarations, tests
     * and names that start with a dot.
     * The method loads only the `@metadata` files. They cannot use top-level `await`.
     *
     * @category indexer
     */
    public entries(): PathEntry[] {
        const glob = new Bun.Glob("**/*.{mts,ts,tsx,mjs,js,jsx}");
        const aliases = new Map<string, string>();
        const modules: {segments: string[]; file: string}[] = [];

        for (const relative of [...glob.scanSync({cwd: this.path})].sort()) {
            const file = `${this.path}/${relative}`;
            const source = relative.replace(/\.[^./]+$/, "");
            const segments = source.split("/");

            if (file === this.#meta.path || /\.(d|test|spec)$/.test(source)) {
                continue;
            }

            if (segments.at(-1) === METADATA) {
                assert(
                    segments.length > 1,
                    new AssertionException(`"${file}" must be in a subdirectory of the indexed directory`),
                );

                aliases.set(segments.slice(0, -1).join("/"), this.loadMetadata(file).alias);
            } else {
                modules.push({segments, file});
            }
        }

        const found = new Map<string, PathEntry>();

        for (const {segments, file} of modules) {
            const path = segments
                .map((segment, position) => {
                    const isDirectory = position < segments.length - 1;

                    return (isDirectory && aliases.get(segments.slice(0, position + 1).join("/"))) || segment;
                })
                .join("/");

            const existing = found.get(path);
            assert(!existing, new AssertionException(`"${existing?.file}" and "${file}" have the same path "${path}"`));

            found.set(path, {path, file});
        }

        return [...found.values()];
    }

    private loadMetadata(file: string): PathMetadata {
        const module: unknown = import.meta.require(file);
        assert(
            object.is(module) && object.has(module, "default") && module.default instanceof PathMetadata,
            new AssertionException(`Default export of "${file}" was not created with PathIndexer.meta`),
        );

        return module.default;
    }
}
