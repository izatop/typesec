import {assert} from "./assert.mjs";
import {is} from "./fn.mjs";
import type {Drop, Entries, KeyOf, Override, Rec, RecKey} from "./type.mjs";

/**
 * Returns the specified key.
 * If the key does not exist, the function throws an exception.
 *
 * @category object
 */
export function key<T extends Rec, K extends KeyOf<T, string>>(value: T, key: K): K {
    assert(has(value, key), `Unknown key ${key} in ${identify(value)}`);

    return key;
}

/**
 * Reads a property.
 * The key determines the result type.
 *
 * @category object
 */
export function prop<T extends Rec, K extends keyof T>(value: T, key: K): T[K] {
    return value[key];
}

/**
 * Converts a record to entries.
 * Each key keeps its associated value type.
 *
 * @category object
 */
export function toEntries<T extends Rec>(value: T): Entries<T>[] {
    return Object.entries(value);
}

/**
 * Builds a record from entries and keeps the key and value types.
 *
 * @category object
 */
export function fromEntries<K extends PropertyKey, V>(value: [K, V][]): Rec<K, V> {
    return Object.fromEntries(value) as Rec<K, V>;
}

/**
 * Rebuilds the original record from entries produced by `toEntries`.
 *
 * @category object
 */
export function reverseEntries<T>(value: Entries<T>[]): T {
    return Object.fromEntries(value) as T;
}

/**
 * Waits for the promises in the `[key, promise]` pairs and returns a record of the results.
 *
 * @category object
 * @category async
 */
export async function fromAsyncEntries<K extends PropertyKey, V>(value: [K, Promise<V>][]): Promise<Rec<K, V>> {
    const entries = await Promise.all(value.map(([key, entry]) => entry.then((value) => [key, value])));

    return Object.fromEntries(entries) as Rec<K, V>;
}

/**
 * Combines two records into a new record.
 * For duplicate keys, the value from `b` has priority.
 *
 * @category object
 */
export function override<A extends Rec, B extends Rec>(a: A, b: B): Override<A, B> {
    return {...a, ...b} as unknown as Override<A, B>;
}

/**
 * Copies the properties of `b` into `a`.
 * This operation changes `a`.
 *
 * @category object
 */
export function assign<A extends Rec, B extends Partial<A>>(a: A, b: B): void {
    Object.assign(a, b);
}

/**
 * Copies the properties whose values differ from the specified value.
 * The result type excludes properties that permit this value type.
 *
 * @category object
 * @example drop(config, undefined)
 */
export function drop<A extends Rec, V>(a: A, dropValue: V): Drop<A, V> {
    return fromEntries(toEntries(a).filter(([, value]) => dropValue !== value)) as unknown as Drop<A, V>;
}

/**
 * Returns a copy without the specified keys.
 *
 * @category object
 */
export function omit<T extends Rec, K extends keyof T>(target: T, ...keys: K[]): Omit<T, K> {
    return reverseEntries(toEntries(target).filter(([key]) => !keys.some((k) => k === key)));
}

/**
 * Returns a copy with only the specified keys.
 *
 * @category object
 */
export function pick<T extends Rec, K extends keyof T>(target: T, ...keys: K[]): Pick<T, K> {
    return reverseEntries(toEntries(target).filter(([key]) => keys.some((k) => k === key)));
}

/**
 * Checks if the value is `null`.
 *
 * @category guard
 */
export function isNull(value: unknown): value is null {
    return value === null;
}

/**
 * Checks if the value is an object.
 * The check excludes arrays and `null`.
 *
 * @category guard
 */
export function isObject<T extends Rec>(value: unknown): value is T {
    return is(value, "object") && value !== null && !Array.isArray(value);
}

/**
 * Checks for all specified keys, including inherited keys.
 * This check narrows the record type.
 *
 * @category guard
 */
export function has<T extends Rec, K extends string>(value: T, ...keys: K[]): value is T & Rec<K, unknown> {
    return keys.every((key) => Reflect.has(value, key));
}

/**
 * Checks if the record has the key and narrows the key type.
 *
 * @category guard
 */
export function hasKeyOf<T extends Rec>(value: T, key: RecKey): key is KeyOf<T> {
    return Reflect.has(value, key);
}

/**
 * Checks if the record has all keys in the list and narrows the list type.
 *
 * @category guard
 */
export function hasKeyListOf<T extends Rec>(value: T, keys: RecKey[]): keys is KeyOf<T>[] {
    return keys.every((key) => Reflect.has(value, key));
}

/**
 * Returns the own keys of the record.
 * You can select string keys or symbol keys.
 *
 * @category object
 * @example keys(config, "string")
 */
export function keys<T extends Rec>(value: T): KeyOf<T>[];
export function keys<T extends Rec>(value: T, type: "string"): KeyOf<T, string>[];
export function keys<T extends Rec>(value: T, type: "symbol"): KeyOf<T, symbol>[];
export function keys<T extends Rec>(value: T, type: "number"): KeyOf<T, symbol>[];
export function keys<T extends Rec, K extends RecKey>(value: T, type?: K): KeyOf<T, any>[] {
    const keys = Reflect.ownKeys(value);

    return type ? keys.filter((key) => is(key, type as any)) : keys;
}

const identifyKeys = ["id", "name"];

/**
 * Gets a name for logs and traces.
 * The function accepts a string or looks for an `id`, a `name` or a constructor name.
 * If necessary, it returns `defaultValue`.
 *
 * @category string
 */
export function identify(target: unknown, defaultValue = "anonymous"): string {
    if (object.is(target) || is(target, "function")) {
        const key = identifyKeys.find((key) => has(target, key) && is(target[key], "string"));

        return key ? identify(Reflect.get(target, key), defaultValue) : identify(target.constructor, defaultValue);
    }

    return is(target, "string") && target ? target : defaultValue;
}

/**
 * Returns the enumerable own values for string keys.
 * The element type is the union of the record value types.
 *
 * @category object
 */
export function values<T extends Rec>(value: T): T[KeyOf<T>][] {
    return Object.values(value) as T[KeyOf<T>][];
}

/**
 * Checks if the value is a plain object.
 * The check excludes class instances.
 *
 * @category guard
 */
function isPlain<T extends Rec>(value: unknown): value is T {
    if (!isObject(value)) {
        return false;
    }

    const proto = Object.getPrototypeOf(value);
    if (proto === null || proto === Object.prototype) {
        return true;
    }

    return proto.constructor === Object;
}

/**
 * Provides functions to check keys, convert entries, combine records and identify objects.
 *
 * @category object
 */
export const object = {
    key,
    prop,
    drop,
    assign,
    identify,
    toEntries,
    reverseEntries,
    fromEntries,
    fromAsyncEntries,
    override,
    isObject,
    isNull,
    has,
    hasKeyOf,
    hasKeyListOf,
    keys,
    values,
    is: isObject,
    isPlain,
    omit,
    pick,
};

export default object;
