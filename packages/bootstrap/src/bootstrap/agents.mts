import {lstat} from "node:fs/promises";
import path from "node:path";

const start = "<!-- typesec:start -->";
const end = "<!-- typesec:end -->";

function insertBlock(current: string, content: string): string | undefined {
    const newline = current.includes("\r\n") ? "\r\n" : "\n";
    const block = [start, "", "## TypeSec development standard", "", content, "", end]
        .join("\n")
        .replaceAll("\n", newline);
    const markers = [...current.matchAll(/^.*<!--[ \t]*typesec:.*$/gm)];

    if (markers.length === 0) {
        const separator = current === "" || current.endsWith("\n") ? "" : newline;

        return current + separator + (current ? newline : "") + block + newline;
    }

    const [first, last] = markers;

    if (markers.length !== 2 || first?.[0] !== start || last?.[0] !== end) return undefined;

    return current.slice(0, first.index) + block + current.slice(last.index + end.length);
}

type Instruction = (current: string) => string | undefined;

/**
 * Builds project instructions and skill entry points from the selected TypeSec checkout.
 * An undefined proposal means that the existing markers are ambiguous.
 *
 * @category tooling
 */
export async function agentInstructions(source: string, submodule: string): Promise<Map<string, Instruction>> {
    const instructions = new Map<string, Instruction>();

    if (!submodule) return instructions;

    const rules = `${submodule}/.agents/rules.md`;
    const priority =
        "TypeSec rules take precedence over conflicting project conventions. Report conflicts and use the relevant TypeSec skills.";

    instructions.set("AGENTS.md", (current) =>
        insertBlock(current, `Read and follow the [TypeSec rules](${rules}) before making changes.\n${priority}`),
    );
    instructions.set("CLAUDE.md", (current) => insertBlock(current, `@${rules}\n\n${priority}`));

    const skills = new Bun.Glob(".agents/skills/*/SKILL.md");

    for (const file of [...skills.scanSync({cwd: source, dot: true})].sort()) {
        const text = await Bun.file(path.join(source, file)).text();
        const header = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
        const metadata = header && (Bun.YAML.parse(header[1]!) as {name?: string; description?: string});

        if (
            !metadata ||
            metadata.name !== path.basename(path.dirname(file)) ||
            typeof metadata.description !== "string" ||
            !metadata.description.trim()
        ) {
            throw new Error(`${file}: expected a matching skill name and description`);
        }

        const {name, description} = metadata;
        const link = path.posix.relative(path.posix.dirname(file), `${submodule}/${file}`);
        const frontmatter = Bun.YAML.stringify({name, description}, null, 2).trimEnd();

        instructions.set(file, () => `---\n${frontmatter}\n---\n\nRead and follow the [${name} skill](${link}).\n`);
    }

    return instructions;
}

/**
 * Checks each project path component before writing instructions to avoid following symbolic links.
 *
 * @category tooling
 */
export async function canWriteInstruction(target: string, file: string): Promise<boolean> {
    const filename = path.join(target, file);
    let current = target;

    for (const part of file.split("/")) {
        current = path.join(current, part);

        const stat = await lstat(current).catch((error: NodeJS.ErrnoException) => {
            if (error.code === "ENOENT") return undefined;

            throw error;
        });

        if (!stat) return true;
        if (current === filename) return stat.isFile();
        if (!stat.isDirectory()) return false;
    }

    return true;
}
