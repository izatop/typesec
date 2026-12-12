/**
 * The kind of symbol in the index.
 * A namespace entry has the kind `member`.
 * A class method has the kind `method`.
 *
 * @category tooling
 */
export type SymbolKind =
    | "function"
    | "type"
    | "interface"
    | "class"
    | "const"
    | "namespace"
    | "member"
    | "method"
    | "enum"
    | "module";

/**
 * The metadata from the JSDoc comment for a symbol.
 *
 * @category tooling
 */
export type SymbolDoc = {
    description?: string;
    category?: string;
    example?: string;
    see?: string[];
    deprecated?: string | true;
};

/**
 * The name, kind, source location and import path of a symbol.
 *
 * @category tooling
 */
export type SymbolEntry = SymbolDoc & {
    /** A stable identifier in the format `<import or package>#<qualified>`. */
    id: string;
    /** Own name, without the namespace or class prefix. */
    name: string;
    /** The name that the caller uses, for example `array.uniq` or `Router.use`. */
    qualified: string;
    kind: SymbolKind;
    package: string;
    /** Public import specifier, or `null` when no entry point re-exports the symbol. */
    import: string | null;
    /** Path relative to the project root. */
    file: string;
    line: number;
    /** The declaration signature. A line break separates each overload. */
    signature: string;
};

/**
 * The entry points, dependencies and documentation coverage of one package.
 *
 * @category tooling
 */
export type PackageEntry = {
    name: string;
    dir: string;
    entries: string[];
    dependencies: string[];
    symbols: number;
    documented: number;
    internal: number;
};

/**
 * The API index for all packages in a project.
 *
 * @category tooling
 */
export type ProjectIndex = {
    root: string;
    packages: PackageEntry[];
    symbols: SymbolEntry[];
};

/**
 * The keywords and filters for a search.
 * Each result must match all keywords.
 *
 * @category tooling
 */
export type SearchQuery = {
    keywords?: string[];
    package?: string;
    kind?: string;
    category?: string;
    limit?: number;
    undocumented?: boolean;
};
