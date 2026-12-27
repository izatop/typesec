import {lstat, mkdir, readlink, symlink} from "node:fs/promises";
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

function inspectPath(filename: string) {
    return lstat(filename).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return undefined;

        throw error;
    });
}

/**
 * Links `cli` in the project to the TypeSec commands. The link is relative, so the project can keep it in Git.
 * Any other content at this path stays unchanged and produces a warning.
 *
 * @category tooling
 */
export async function syncCli(target: string, submodule: string, log: (line: string) => void): Promise<void> {
    const expected = `${submodule}/cli`;
    const link = path.join(target, "cli");
    const existing = await inspectPath(link);

    if (existing) {
        if (!existing.isSymbolicLink() || (await readlink(link)) !== expected) {
            log(`warning: cli already exists, expected a link to ${expected}, kept`);
        }

        return;
    }

    await symlink(expected, link, "dir");
    log(`cli: linked to ${expected}`);
}

/**
 * Links Claude to the original skills in TypeSec and checks existing links in other projects.
 * Only the exact relative target is valid. Keep conflicting paths and warn once.
 *
 * @category tooling
 */
export async function syncClaudeSkills(
    target: string,
    isTypeSec: boolean,
    log: (line: string) => void,
): Promise<"linked" | "separate" | "skipped"> {
    const directory = path.join(target, ".claude");
    const parent = await inspectPath(directory);

    if (parent && !parent.isDirectory()) {
        log("warning: .claude is a symbolic link or incompatible path, kept");

        return "skipped";
    }

    const expected = "../.agents/skills";
    const link = path.join(directory, "skills");
    const existing = await inspectPath(link);

    if (existing?.isSymbolicLink()) {
        const actual = await readlink(link);

        if (actual === expected) return "linked";

        log(`warning: .claude/skills points to ${actual}, expected ${expected}, kept`);

        return "skipped";
    }

    if (!isTypeSec && (!existing || existing.isDirectory())) return "separate";

    if (existing) {
        log(`warning: .claude/skills already exists, expected a link to ${expected}, kept`);

        return "skipped";
    }

    if (!parent) await mkdir(directory);
    await symlink(expected, link, "dir");
    log(`.claude/skills: linked to ${expected}`);

    return "linked";
}

/**
 * Builds project instructions and skill entry points from the selected TypeSec checkout.
 * An undefined proposal means that the existing markers are ambiguous.
 *
 * @category tooling
 */
export async function agentInstructions(
    source: string,
    submodule: string,
    separateClaudeSkills: boolean,
): Promise<Map<string, Instruction>> {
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
        const frontmatter = Bun.YAML.stringify({name, description}, null, 2).trimEnd();
        const dir = path.posix.dirname(file);
        const index = path.posix.relative(dir, rules);
        const skill = path.posix.relative(dir, `${submodule}/${file}`);
        const entry = () =>
            `---\n${frontmatter}\n---\n\nFollow the [TypeSec rules](${index}) and the [${name} skill](${skill}).\n`;

        instructions.set(file, entry);
        if (separateClaudeSkills) instructions.set(`.claude/skills/${name}/SKILL.md`, entry);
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

        const stat = await inspectPath(current);

        if (!stat) return true;
        if (current === filename) return stat.isFile();
        if (!stat.isDirectory()) return false;
    }

    return true;
}
