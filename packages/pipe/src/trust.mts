import type {Step} from "./interfaces.mjs";

/**
 * Specifies the result type of a transformation without a runtime check.
 * Use this function only if you know that the result has the required type.
 *
 * @category pipeline
 * @example transform(trust<Label>(), (payment) => `#${payment.id}`)
 * @see transform
 */
export function trust<T>(): Step<T, T> {
    return (value) => value;
}
