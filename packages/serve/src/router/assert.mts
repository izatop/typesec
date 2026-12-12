import {ServeError} from "../proto/ServeError.mjs";

/**
 * Narrows the value if it converts to `true`.
 * Otherwise, the function throws `ServeError` with the specified status code.
 *
 * @category http
 * @example assert(user, "Not found", 404)
 */
export function assert(value: unknown, message?: string, code?: number): asserts value {
    if (!value) {
        throw new ServeError(message, code);
    }
}
