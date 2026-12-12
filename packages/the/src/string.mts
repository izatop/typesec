import type {Nullable} from "@typesec/the";

/**
 * Compares two strings without regard to letter case.
 * Either value can be `null`.
 *
 * @category string
 */
function cmp(a: Nullable<string>, b: Nullable<string>): boolean {
    return a?.toLowerCase() === b?.toLocaleLowerCase();
}

/**
 * Lowercases a string.
 *
 * @category string
 */
function lower(value: string): string {
    return value.toLowerCase();
}

/**
 * Uppercases a string.
 *
 * @category string
 */
function upper(value: string): string {
    return value.toUpperCase();
}

/**
 * Compares strings case-insensitively and converts text to lowercase or uppercase.
 *
 * @category string
 */
export const string = {
    cmp,
    lower,
    upper,
};
