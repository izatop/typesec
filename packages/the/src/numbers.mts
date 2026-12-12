import {fn} from "./fn.mjs";

/**
 * Checks for a number other than `NaN`.
 * The check includes both infinities.
 * To exclude infinities, use `isFinite`.
 *
 * @category number
 */
function is(value: unknown): value is number {
    return fn.is(value, "number") && !isNaN(value);
}

/**
 * Checks for a finite number.
 * The check excludes `NaN` and both infinities.
 *
 * @category number
 */
function isFinite(value: unknown): value is number {
    return is(value) && Number.isFinite(value);
}

/**
 * Checks if `typeof value` is `number`.
 * The check includes `NaN`.
 *
 * @category number
 */
function isUnsafe(value: unknown): value is number {
    return fn.is(value, "number");
}

/**
 * Checks if the value is a safe integer.
 *
 * @category number
 */
function isInt(value: unknown): value is number {
    return Number.isSafeInteger(value);
}

/**
 * Checks if the value is a number greater than `n`.
 *
 * @category number
 */
function gt(value: unknown, n: number): value is number {
    return is(value) && value > n;
}

/**
 * Checks if the value is a number greater than or equal to `n`.
 *
 * @category number
 */
function gte(value: unknown, n: number): value is number {
    return is(value) && value >= n;
}

/**
 * Checks if the value is a number less than `n`.
 *
 * @category number
 */
function lt(value: unknown, n: number): value is number {
    return is(value) && value < n;
}

/**
 * Checks if the value is a number less than or equal to `n`.
 *
 * @category number
 */
function lte(value: unknown, n: number): value is number {
    return is(value) && value <= n;
}

/**
 * Converts a string or number to a finite number.
 * If conversion fails, the function returns the specified default value.
 *
 * @category number
 * @example numbers.toFinite(process.env.PORT, 3000)
 */
function toFinite(value: unknown, fallback: number): number {
    const parsed = fn.is(value, "string") || is(value) ? +value : fallback;

    return isFinite(parsed) ? parsed : fallback;
}

/**
 * Returns a random integer from `min` to `max`.
 * The range includes both limits.
 *
 * @category number
 */
function random(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Provides functions to check, compare and convert numbers.
 *
 * @category number
 */
export const numbers = {
    is,
    isFinite,
    toFinite,
    isInt,
    isUnsafe,
    gt,
    gte,
    lt,
    lte,
    random,
};
