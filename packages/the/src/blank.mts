import {isNull} from "./object.mjs";

/**
 * The value kinds `isBlank` inspects.
 *
 * @category guard
 */
export type BankTypeList = "string" | "number" | "object";

/**
 * Checks for a blank value.
 * Blank values include `null`, `undefined`, empty strings and arrays with only empty slots or `undefined`.
 * Other objects are blank if they have no enumerable own string keys.
 * Zero and `false` are not blank.
 *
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
