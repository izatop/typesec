import {isNull} from "./object.mjs";

/**
 * The value kinds `isBlank` inspects.
 * @category guard
 */
export type BankTypeList = "string" | "number" | "object";

/**
 * Whether a value carries no content: `undefined`, an empty string, `null`, an empty object, or an array of holes.
 *
 * Zero and `false` are content, so they are not blank.
 * @category guard
 */
export function isBlank(value: unknown) {
    switch (typeof value) {
        case "undefined":
            return true;

        case "string":
            return value === "";

        case "object":
            return Array.isArray(value)
                ? value.every((item) => item === undefined)
                : isNull(value) || Object.keys(value).length === 0;
    }

    return false;
}
