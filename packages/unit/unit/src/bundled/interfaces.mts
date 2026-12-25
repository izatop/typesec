import type {Fn, Nullish, Optional, Rec} from "@typesec/the";

/**
 * Overrides one variable with a string or a synchronous function.
 * The function receives the original value or `undefined` and the original environment.
 * Return a string to set the variable, or `null` or `undefined` to remove it from the unit's copy.
 *
 * @category unit
 * @see EnvironmentMap
 */
export type EnvironmentResolver = string | Fn<[value: Optional<string>, env: Bun.Env], Nullish<string>>;

/**
 * Maps keys declared in `Bun.Env` to overrides for one unit.
 * The CLI evaluates the resolvers independently. Omitted keys retain their original values.
 *
 * @category unit
 * @see UnitMeta
 * @see EnvironmentResolver
 */
export type EnvironmentMap = Partial<Rec<keyof Bun.Env, EnvironmentResolver>>;
