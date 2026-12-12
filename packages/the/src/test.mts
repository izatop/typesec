import type {Equal, Extends, HasNull, HasUndefined} from "./type.mjs";

/**
 * Checks at compile time if two types are identical.
 * At runtime, the function returns the boolean argument.
 *
 * @category testing
 * @example expect(isXEqualToY<A, B>(true)).toBeTrue();
 */
export function isXEqualToY<X, Y>(equal: Equal<X, Y>): boolean {
    return equal;
}

/**
 * Checks at compile time if you can assign a value of type `X` to a variable of type `Y`.
 *
 * @category testing
 * @example expect(isXExtendsOfY<A, B>(true)).toBeTrue();
 */
export function isXExtendsOfY<X, Y>(equal: Extends<X, Y>): boolean {
    return equal;
}

/**
 * Checks at compile time if `X` permits `null`.
 *
 * @category testing
 */
export function isXHasNull<X>(equals: HasNull<X>) {
    return equals;
}

/**
 * Checks at compile time if `X` permits `undefined`.
 *
 * @category testing
 */
export function isXHasUndefined<X>(equals: HasUndefined<X>) {
    return equals;
}
