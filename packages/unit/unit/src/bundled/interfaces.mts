import type {Fn, Rec} from "@typesec/the";

/**
 * A value of an environment entry or a function that creates it from a string.
 *
 * @category unit
 * @see EnvironmentMap
 */
export type EnvironmentValue<T = unknown> = T | Fn<[value: string], T>;

/**
 * The environment entries that a runnable unit declares.
 * Each entry is a pair of a string and an `EnvironmentValue`.
 *
 * @category unit
 * @see RunnableMeta
 */
export type EnvironmentMap = Rec<string, [string, EnvironmentValue]>;
