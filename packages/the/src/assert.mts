import {AssertionException, ValidationException} from "./errors.mjs";
import {defnify} from "./fn.mjs";

/**
 * The exception that `assert` throws if you supply a message.
 *
 * @category assert
 */
export {AssertionException};

/**
 * Compatibility alias for `AssertionException`.
 *
 * @deprecated Use `AssertionException`.
 * @category assert
 */
export const AssertionError = AssertionException;

/**
 * Compatibility alias for `AssertionException`.
 *
 * @deprecated Use `AssertionException`.
 * @category assert
 */
export type AssertionError = AssertionException;

/**
 * A message, an error or a function that supplies an error only if the check fails.
 *
 * @category assert
 */
export type AssertionReason = string | Error | (() => Error);

/**
 * The type of `assert` and its `validate` method.
 * Both checks narrow the input type.
 *
 * @category assert
 */
export type Assert = {
    (value: unknown, reason: AssertionReason): asserts value;
    /** Throws `ValidationException` for a message. You can also supply an error or a factory. */
    validate(value: unknown, reason: AssertionReason): asserts value;
};

/**
 * Narrows the input type if the value converts to `true`.
 * On failure, a message causes `AssertionException` for `assert` or `ValidationException` for `assert.validate`.
 * Both functions keep the error that you supply.
 * An error factory runs once and only on failure.
 *
 * @category assert
 * @example assert(connection, "Connection must be initialized");
 */
export const assert: Assert = Object.assign(
    function assert(value: unknown, reason: AssertionReason): asserts value {
        if (value) {
            return;
        }

        const failure = defnify(reason);

        throw typeof failure === "string" ? new AssertionException(failure) : failure;
    },
    {
        /** Narrows the input type. Only a failed check calls the error factory. */
        validate(value: unknown, reason: AssertionReason): asserts value {
            if (value) {
                return;
            }

            const failure = defnify(reason);

            throw typeof failure === "string" ? new ValidationException(failure) : failure;
        },
    },
);
