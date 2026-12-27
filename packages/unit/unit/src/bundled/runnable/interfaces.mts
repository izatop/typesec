import type {Rec} from "@typesec/the";

/**
 * The package data, path and environment variables that a unit receives when it starts.
 * The CLI supplies the package manifest, its absolute directory and the result of `resolveEnv`.
 * Direct callers supply the final `env` themselves.
 *
 * @category unit
 * @see RunnableAbstract.run
 */
export type RunningContext<TEnv = Bun.Env> = {
    package: Rec<string, unknown>;
    path: string;
    env: TEnv;
};
