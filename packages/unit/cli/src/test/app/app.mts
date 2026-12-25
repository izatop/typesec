import {use, watch} from "@typesec/runtime";
import {index, RunnableAbstract, type RunnableMeta, type RunningContext, unit} from "@typesec/unit";

/** Prints its context, waits until its task ends and prints each step of the shutdown. */
class AppUnit extends RunnableAbstract<RunnableMeta> {
    public async run(context: RunningContext): Promise<null> {
        const {APP_FAILURE} = context.environment as Record<string, string | undefined>;

        if (APP_FAILURE) {
            throw new Error(APP_FAILURE);
        }

        // A pending promise does not keep the process alive, unlike the server of a real unit.
        const keepAlive = setInterval(() => {}, 1000);

        use().defer(async () => {
            clearInterval(keepAlive);
            await Bun.sleep(50);
            console.log("released");
        });

        console.log(JSON.stringify({name: context.package["name"], path: context.path}));
        await watch();
        console.log("stopped");

        return null;
    }
}

export const app = unit(AppUnit, {indexer: index(import.meta), environment: {}});
