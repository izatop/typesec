import type {Rec} from "@typesec/the";

/**
 * The package data, path and environment variables that a unit receives when it starts.
 * The CLI supplies the package manifest, its absolute directory and a copy of `Bun.env`
 * with the unit's overrides applied. Direct callers supply the final `env` themselves.
 *
 * @category unit
 * @see RunnableAbstract.run
 */
export type RunningContext = {
    package: Rec<string, unknown>;
    path: string;
    env: Bun.Env;
};
