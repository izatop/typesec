import {type Fn, fn, type Promisify} from "@typesec/the";

/**
 * Removes duplicates and keeps the order of first occurrence.
 * If you supply `map`, the result contains the unique mapped values.
 *
 * @category collection
 * @example array.uniq(users, (user) => user.id)
 */
function uniq<T>(values: T[]): T[];
function uniq<T, R>(values: T[], map: (value: T) => R): R[];
function uniq(values: any[], map?: Fn<[any], any>): any[] {
    return [...new Set(map ? values.map(map) : values).values()];
}

/**
 * Returns an array unchanged.
 * For a single value, the function returns an array with that value.
 *
 * @category collection
 */
function arraify<T>(value: T | T[]): T[] {
    return Array.isArray(value) ? value : [value];
}

/**
 * Returns the first array item or `undefined` for an empty array.
 * Other values stay unchanged.
 *
 * @category collection
 */
function dearraify<T>(value: T | T[]): T | undefined {
    return Array.isArray(value) ? value[0] : value;
}

/**
 * Waits for an array and returns its first item without removal.
 * You can supply an array, a promise or a factory.
 *
 * @category collection
 */
async function asyncShift<T>(input: Promisify<T[]> | Fn<[], Promisify<T[]>>): Promise<T | undefined> {
    const [first] = await (fn.is(input, "function") ? input() : input);

    return first;
}

/**
 * Groups values into a `Map` by a computed key.
 *
 * @category collection
 * @example array.group(orders, (order) => order.status)
 */
function group<T, R>(values: T[], by: (value: T) => R): Map<R, T[]> {
    const groups = new Map<R, T[]>();
    for (const value of values) {
        const key = by(value);
        const group = groups.getOrInsertComputed(key, () => []);
        group.push(value);
    }

    return groups;
}

/**
 * Builds a `Map` from the keys that `by` returns.
 * Each key has only the last item with that key.
 *
 * @category collection
 */
function map<T, R>(values: T[], by: (value: T) => R): Map<R, T> {
    const mapping = new Map<R, T>();
    for (const value of values) {
        mapping.set(by(value), value);
    }

    return mapping;
}

/**
 * Provides array functions for duplicate removal, grouping and lookup by key.
 *
 * @category collection
 */
export const array = {
    uniq,
    arraify,
    dearraify,
    group,
    map,
    /**
     * Array helpers that await their input.
     *
     * @category collection
     */
    async: {
        shift: asyncShift,
    },
};
