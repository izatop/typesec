import {assert} from "@typesec/the/assert";
import {fn} from "@typesec/the/fn";
import {object} from "@typesec/the/object";
import type {Rec} from "@typesec/the/type";

import {Contract} from "./class/Contract.mjs";
import type {Domain} from "./interfaces.mjs";

const registry = new Map();

/**
 * Creates a named tree of contracts.
 * Share one domain between the client and backend. Use plain objects for small groups.
 * For faster TypeScript completion in large domains, export one namespace per group
 * from its own module. Import the groups by name and let TypeScript infer the domain.
 * Keep schemas and helpers outside the groups.
 * The function throws an error if the process already has a domain with this name
 * or if the tree contains a value that is not a contract or a plain object.
 *
 * @category rpc
 * @example
 * export namespace users {
 *     export const get = contract({input: z.string(), output: z.string()});
 * }
 * const api = domain("Directory", {users});
 * @see contract
 */
export function domain<N extends string, T extends Rec<string, unknown>>(name: N, schema: T): Domain<N, T> {
    assert(!registry.has(name), `Domain ${name} is already exists`);
    registry.set(name, true);

    return {name, root: normalize(schema, [name])};
}

function normalize<T extends Rec<string, unknown>>(schema: T, paths: string[]): T {
    const root: Rec = {};
    for (const [key, value] of object.toEntries(schema)) {
        root[key] = invariant(key, value, paths.join("."));
    }

    return root;
}

function invariant<K, V>(key: K, value: V, paths: string) {
    assert(fn.is(key, "string"), `Wrong domain leaf ${paths}: ${key}`);
    if (value instanceof Contract) {
        return value;
    }

    assert(object.isPlain(value), `Wrong domain leaf ${paths}.${key} value: ${value}`);

    return normalize(value, [paths]);
}
