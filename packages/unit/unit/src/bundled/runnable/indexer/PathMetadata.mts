import {assert, AssertionException} from "@typesec/the";

/**
 * The settings of a directory with modules.
 *
 * @category indexer
 * @see PathIndexer.meta
 */
export type PathMetadataOptions = {
    /** The path segment that replaces the directory name. */
    readonly alias: string;
};

/**
 * Stores the settings of a directory.
 * To create the settings, call `indexer.meta` and export the result by default from the `@metadata` file.
 *
 * @category indexer
 * @see PathIndexer.meta
 */
export class PathMetadata {
    readonly #alias: string;

    constructor({alias}: PathMetadataOptions) {
        assert(
            alias !== "" && !alias.includes("/"),
            new AssertionException(`Directory alias "${alias}" must be one path segment`),
        );

        this.#alias = alias;
    }

    /**
     * Returns the path segment that replaces the directory name.
     *
     * @category indexer
     */
    public get alias(): string {
        return this.#alias;
    }
}
