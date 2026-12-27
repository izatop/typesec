import {program} from "@commander-js/extra-typings";
import {main} from "@typesec/runtime";

import {loadUnit, runUnit} from "./helpers.mjs";
import {findPackage} from "./workspace.mjs";

const SHUTDOWN_TIMEOUT = [
    "--shutdown-timeout <time>",
    "Time from the exit signal to the end of the process, such as 50s. It overrides SHUTDOWN_TIMEOUT",
] as const;

async function start(name: string, {shutdownTimeout}: {shutdownTimeout?: string}): Promise<void> {
    const target = await findPackage(name, process.cwd());
    const unit = await loadUnit(target);
    const env = unit.resolveEnv({SHUTDOWN_TIMEOUT: shutdownTimeout});

    await main(() => runUnit(unit, target, env), {shutdownTimeout: env.SHUTDOWN_TIMEOUT});
}

program
    .name("unit")
    .description("Run TypeSec units")
    .enablePositionalOptions()
    .passThroughOptions()
    .argument("<package>", "Package name, such as @app/web")
    .argument("[args...]", "Arguments that the unit can read from process.argv")
    .option(...SHUTDOWN_TIMEOUT)
    .action((name, _args, options) => start(name, options));

program
    .command("run")
    .description("Run TypeSec units")
    .argument("<package>", "Package name, such as @app/web")
    .option(...SHUTDOWN_TIMEOUT)
    .action((name, _options, command) => start(name, command.optsWithGlobals()));

await program.parseAsync();
