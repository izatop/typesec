import type {Arrayify, Fn, LikeString} from "@typesec/the";
import {isArray, isObject} from "radash";

/**
 * An object that supplies its `name` as a cache key.
 *
 * @category cache
 */
export type CacheNamedKey = {name: string};
/**
 * A string-like value, a named object or an array of these values.
 * A slash separates the parts of an array key.
 *
 * @category cache
 */
export type CacheKey = Arrayify<CacheNamedKey | LikeString>;
/**
 * The shared cache for `persist` in this process.
 *
 * @category cache
 */
export const store = new Map();

/**
 * Calculates and stores a value on the first request for a key.
 * Later requests return the stored value.
 * The cache keeps the value until the process ends.
 *
 * @category cache
 * @example persist(["user", id], () => db.user(id))
 */
export async function persist<T>(key: CacheKey, ensure: Fn<[], Promise<T>>): Promise<T> {
    key = resolve(key);
    const value = store.get(key) ?? (await ensure());
    if (!store.has(key)) {
        store.set(key, value);
    }

    return value;
}

function resolve(key: CacheKey): string {
    if (isArray(key)) {
        return key.map(resolve).join("/");
    }

    if (isNamedKey(key)) {
        return key.name;
    }

    return key.toString();
}

function isNamedKey(key: CacheKey): key is CacheNamedKey {
    return isObject(key) && Reflect.has(key, "name");
}
