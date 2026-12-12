import type {Guard} from "./type.mjs";

/**
 * Converts a boolean predicate to a type guard for `T`.
 * The predicate must check all requirements of `T`.
 *
 * @category guard
 * @example const isString = guard.make<string>((value) => typeof value === "string");
 */
export function make<T>(validator: (value: unknown) => boolean): Guard<T> {
    return (value): value is T => validator(value);
}

/**
 * Type guard construction.
 *
 * @category guard
 */
export const guard = {
    make,
};
