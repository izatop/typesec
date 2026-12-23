import type {Rec} from "@typesec/the";

/**
 * The package data, path and environment variables that a unit receives when it starts.
 *
 * @category unit
 * @see RunnableAbstract.run
 */
export type RunningContext = {
    package: Rec<string, unknown>;
    path: string;
    environment: Bun.Env;
};
