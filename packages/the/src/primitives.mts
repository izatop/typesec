import type {Fn, Rec} from "@typesec/the";

/**
 * The shape of the `primitives` sample set.
 *
 * @category testing
 */
export type PrimitiveList = {
    Object: Rec;
    Array: any[];
    Float: number;
    Number: number;
    BigInt: bigint;
    True: true;
    False: false;
    String: string;
    Closure: Fn;
    Function: Fn;
};

const empty: Rec = {};

/**
 * Sample values for type guard tests.
 * The samples include objects, arrays, numbers, booleans, strings and functions.
 *
 * @category testing
 */
export const primitives: PrimitiveList = {
    /**
     * A test fixture for an empty plain object.
     *
     * @category testing
     */
    Object: empty,
    /**
     * A test fixture for an empty array.
     *
     * @category testing
     */
    Array: [],
    /**
     * A test fixture for a fractional number.
     *
     * @category testing
     */
    Float: 1.1,
    /**
     * A test fixture for an integer.
     *
     * @category testing
     */
    Number: 1,
    /**
     * A test fixture for a bigint.
     *
     * @category testing
     */
    BigInt: 1n,
    /**
     * A test fixture for the boolean `true`.
     *
     * @category testing
     */
    True: true,
    /**
     * A test fixture for the boolean `false`.
     *
     * @category testing
     */
    False: false,
    /**
     * A test fixture for a non-empty string.
     *
     * @category testing
     */
    String: "Hello, tests!",
    /**
     * A test fixture for an arrow function returning `undefined`.
     *
     * @category testing
     */
    Closure: () => void 0,
    /**
     * A test fixture for a function named `named`.
     *
     * @category testing
     */
    Function: function named() {},
};
