import {use, watch} from "@typesec/runtime";
import {
    index,
    RunnableAbstract,
    type RunnableMeta,
    type RunningContext,
    unit,
    UnitEnvSchema,
    type UnitMeta,
} from "@typesec/unit";
import z from "zod";

const AppEnvSchema = UnitEnvSchema.extend({
    APP_FAILURE: z.string().optional(),
    APP_HANG: z.stringbool().default(false),
});

type AppEnv = z.output<typeof AppEnvSchema>;

/** Prints its context, waits until its task ends and prints each step of the shutdown. */
class AppUnit extends RunnableAbstract<RunnableMeta, AppEnv> {
    constructor(meta: RunnableMeta & UnitMeta) {
        super(meta, AppEnvSchema);
    }

    public async run(context: RunningContext<AppEnv>): Promise<null> {
        const {APP_FAILURE, APP_HANG} = context.env;

        if (APP_FAILURE) {
            throw new Error(APP_FAILURE);
        }

        // A pending promise does not keep the process alive, unlike the server of a real unit.
        const keepAlive = setInterval(() => {}, 1000);

        use().defer(async () => {
            clearInterval(keepAlive);
            await Bun.sleep(APP_HANG ? 4_000 : 10);
            console.log("released");
        });

        console.log(JSON.stringify({name: context.package["name"], path: context.path}));
        await watch();
        console.log("stopped");

        return null;
    }
}

export const app = unit(AppUnit, {indexer: index(import.meta)});
