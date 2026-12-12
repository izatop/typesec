import type {SymbolDoc} from "./interfaces.mjs";

const tagMatch = /^\s*@(\w+)[ \t]*(.*)$/;

/**
 * Checks if a comment is a JSDoc block.
 * The parser removes the delimiters, so the remaining text must start with an asterisk.
 *
 * @category tooling
 */
export function isDocComment(value: string): boolean {
    return value.startsWith("*");
}

/**
 * Extracts metadata from JSDoc.
 * The first tag ends the description.
 * The parser reads `@category`, `@example`, `@see` and `@deprecated`.
 * It ignores other tags.
 *
 * @category tooling
 */
export function parseDoc(value: string): SymbolDoc {
    const description: string[] = [];
    const example: string[] = [];
    const see: string[] = [];
    const doc: SymbolDoc = {};

    let current: "description" | "example" | null = "description";

    for (const line of clean(value)) {
        const tag = line.match(tagMatch);
        if (!tag) {
            if (current === "description") description.push(line);
            if (current === "example") example.push(line);

            continue;
        }

        const [, name = "", rest = ""] = tag;
        current = null;

        switch (name) {
            case "category":
                doc.category = rest.trim();
                break;
            case "example":
                current = "example";
                if (rest.trim()) example.push(rest);
                break;
            case "see":
                if (rest.trim()) see.push(rest.trim());
                break;
            case "deprecated":
                doc.deprecated = rest.trim() || true;
                break;
        }
    }

    const summary = join(description);
    if (summary) doc.description = summary;

    const snippet = join(example);
    if (snippet) doc.example = snippet;

    if (see.length > 0) doc.see = see;

    return doc;
}

function clean(value: string): string[] {
    return value
        .slice(1)
        .split("\n")
        .map((line) => line.replace(/^\s*\*[ \t]?/, "").trimEnd());
}

function join(lines: string[]): string {
    return lines
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}
