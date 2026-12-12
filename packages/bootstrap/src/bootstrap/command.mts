import {createInterface, type Interface} from "node:readline/promises";

import {Command} from "@commander-js/extra-typings";

import {type ScriptChoice, sync, type SyncPrompt} from "./sync.mjs";

const write = (value: string): void => void process.stdout.write(`${value}\n`);

/**
 * Requests approval in the terminal. Without a terminal, `sync` keeps local files that differ from the
 * template.
 */
function terminalPrompt(terminal: Interface): SyncPrompt {
    return {
        async replaceFile(file, diff) {
            write(`\n${diff}\n`);
            const answer = await terminal.question(`Replace ${file} with the template? [y/N] `);

            return answer.trim().toLowerCase() === "y";
        },
        async replaceScript(name, current, proposed) {
            write(`\nscripts.${name}\n  project: ${current}\n  typesec: ${proposed}`);
            const answer = await terminal.question("[k]eep, [r]eplace, replace [a]ll remaining? [K/r/a] ");
            const choices: Record<string, ScriptChoice> = {r: "replace", a: "all"};

            return choices[answer.trim().toLowerCase()] ?? "keep";
        },
        async removeScript(name, current, replacement) {
            write(`\nscripts.${name}: ${current}\n  TypeSec replaced it with scripts.${replacement}`);
            const answer = await terminal.question(`Remove scripts.${name}? [y/N] `);

            return answer.trim().toLowerCase() === "y";
        },
        async removeDependency(name, replacement) {
            write(`\ndevDependencies.${name}\n  TypeSec replaced it with ${replacement}`);
            const answer = await terminal.question(`Remove ${name} and its catalog entries? [y/N] `);

            return answer.trim().toLowerCase() === "y";
        },
    };
}

async function install(target: string): Promise<void> {
    const proc = Bun.spawn(["bun", "install"], {cwd: target, stdout: "inherit", stderr: "inherit"});
    if ((await proc.exited) !== 0) throw new Error("bun install failed");
}

/**
 * Creates or updates the TypeSec configuration for a project.
 *
 * @category tooling
 */
export function syncCommand(): Command {
    return new Command("sync")
        .description("Add TypeSec's configuration files, catalog, dependencies and scripts to the project")
        .option(
            "-t, --target <path>",
            "Set up or update the project at this path (defaults to syncing the working directory)",
        )
        .option("--no-install", "Skip bun install after updating package.json")
        .action(async (options) => {
            const terminal = process.stdin.isTTY
                ? createInterface({input: process.stdin, output: process.stdout})
                : undefined;

            try {
                await sync({
                    target: options.target ?? process.cwd(),
                    initialize: options.target !== undefined,
                    prompt: terminal && terminalPrompt(terminal),
                    install: options.install ? install : undefined,
                    log: write,
                });
            } catch (reason) {
                process.exitCode = 1;
                write(reason instanceof Error ? reason.message : `${reason}`);
            } finally {
                terminal?.close();
            }
        });
}

/**
 * Provides the original `bootstrap sync` command for existing scripts.
 *
 * @category tooling
 */
export function bootstrapCommand(): Command {
    return new Command("bootstrap").description("Set up a project that consumes TypeSec").addCommand(syncCommand());
}
