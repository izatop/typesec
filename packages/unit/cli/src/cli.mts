import {program} from "@commander-js/extra-typings";
import {main} from "@typesec/runtime";

import {loadUnit, runUnit} from "./run.mjs";
import {findPackage} from "./workspace.mjs";

program.name("unit").description("Run TypeSec units");

program
    .command("run")
    .description("Run the unit that a workspace package exports")
    .argument("<package>", "Package name, such as @app/web")
    .action(async (name) => {
        const target = await findPackage(name, process.cwd());
        const unit = await loadUnit(target);

        await main(() => runUnit(unit, target));
    });

await program.parseAsync();
