import {Command} from "@commander-js/extra-typings";

import {updateDocs} from "./docs.mjs";
import type {ProjectIndex} from "./interfaces.mjs";
import {type Format, renderPackages, renderSymbol, renderSymbols} from "./render.mjs";
import {indexProject} from "./resolve.mjs";
import {lookup, search} from "./search.mjs";
import {findRoot} from "./workspace.mjs";

type FormatOptions = {json?: boolean; yaml?: boolean};

const write = (value: string): void => void process.stdout.write(`${value}\n`);

/**
 * Finds the checkout for the API index. The search starts in the current directory. If this search fails, the
 * command uses the checkout that contains the executable. This lets a project use the TypeSec submodule
 * without an explicit `--root` option.
 */
function rootOf(explicit?: string): Promise<string> {
    if (explicit) return findRoot(explicit);

    return findRoot(process.cwd()).catch(() => findRoot(import.meta.dir));
}

/** Reports an absent or incorrect project root with a short message. */
async function load(start?: string): Promise<ProjectIndex> {
    try {
        return await indexProject(await rootOf(start));
    } catch (reason) {
        process.exitCode = 1;
        write(reason instanceof Error ? reason.message : `${reason}`);
        process.exit(1);
    }
}

function formatOf(options: FormatOptions): Format {
    if (options.json) return "json";
    if (options.yaml) return "yaml";

    return "text";
}

/**
 * Provides the `search`, `show`, `docs` and `packages` commands for both `typesec api` and `typesec-api`.
 *
 * @category tooling
 */
export function apiCommand(name: string): Command<[], {root?: string}> {
    const cli = new Command(name)
        .description("Public API index of a TypeSec project: packages, functions, types, with keyword search")
        .option("-r, --root <path>", "TypeSec checkout to index; found automatically when omitted");

    cli.command("docs")
        .description("Generate package README files from manifests, guides and public API comments")
        .option("-p, --package <name>", "Select an exact package name or its unscoped name")
        .option("--check", "Report stale files without writing them")
        .action(async (options) => {
            try {
                const index = await indexProject(cli.opts().root ?? process.cwd());
                const changed = await updateDocs(index, options);
                for (const file of changed) {
                    write(`${options.check ? "Outdated" : "Updated"} ${file}`);
                }
                if (options.check && changed.length) process.exitCode = 1;
            } catch (error) {
                process.exitCode = 1;
                write(error instanceof Error ? error.message : String(error));
            }
        });

    cli.command("packages")
        .description("List the packages, their entry points and documentation coverage")
        .option("--json", "Machine-readable output")
        .option("--yaml", "Machine-readable output")
        .action(async (options) => {
            const index = await load(cli.opts().root);
            write(renderPackages(index.packages, formatOf(options)));
        });

    cli.command("search", {isDefault: true})
        .argument("[keywords...]", "Keywords; every one has to match. Without any, lists everything the filters allow")
        .description("Search functions, types, classes and namespace members")
        .option("-p, --package <name>", "Restrict to a package, by full or partial name")
        .option("-k, --kind <kind>", "function | type | class | const, or an exact kind such as method")
        .option("-c, --category <name>", "Restrict to a @category")
        .option("-l, --limit <count>", "Maximum results", Number)
        .option("-u, --undocumented", "Only symbols without a description")
        .option("--json", "Machine-readable output")
        .option("--yaml", "Machine-readable output")
        .action(async (keywords, options) => {
            const index = await load(cli.opts().root);
            const found = search(index, {
                keywords,
                package: options.package,
                kind: options.kind,
                category: options.category,
                limit: options.limit,
                undocumented: options.undocumented,
            });

            write(renderSymbols(found, formatOf(options)));
        });

    cli.command("show")
        .argument("<name>", "Qualified name such as array.uniq, or a bare name")
        .description("Show one symbol in full: signature, import path, source location, docs")
        .option("--json", "Machine-readable output")
        .option("--yaml", "Machine-readable output")
        .action(async (name, options) => {
            const index = await load(cli.opts().root);
            const found = lookup(index, name);
            const format = formatOf(options);

            if (found.length === 0) {
                process.exitCode = 1;
                write(`Unknown symbol "${name}". Try: ${invocation(cli)} search ${name}`);

                return;
            }

            if (format !== "text") {
                write(renderSymbols(found, format));

                return;
            }

            write(found.map((symbol) => renderSymbol(symbol, format)).join("\n\n"));
        });

    return cli;
}

/** The command name that the caller used, either `typesec api` or `typesec-api`. */
function invocation(command: Command<any, any>): string {
    const names: string[] = [];

    for (let at: Command<any, any> | null = command; at; at = at.parent as Command<any, any> | null) {
        names.unshift(at.name());
    }

    return names.join(" ");
}
