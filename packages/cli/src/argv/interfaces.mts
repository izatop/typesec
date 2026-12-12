import type {Rec} from "@typesec/the";

import type {ArgvOption} from "./ArgvOption.mjs";

/**
 * The flags and value name for an option, for example `-p, --port <port>`.
 *
 * @category cli
 */
export type OptionPattern<T extends string> = `${string} <${T}>`;

/**
 * The result type for command line options.
 * Required values have type `string`.
 * Optional values have type `string | undefined`.
 *
 * @category cli
 */
export type ParseOptions<O extends Rec<string, ArgvOption<string, boolean>>> = {
    [K in keyof O]: O[K] extends ArgvOption<any, infer R> ? (R extends true ? string : string | undefined) : never;
};
