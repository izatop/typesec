import {assert} from "./assert.mjs";
import {isBlank} from "./blank.mjs";
import {is} from "./fn.mjs";
import object from "./object.mjs";
import type {HasUndefined, KeyOf, RequiresKeysOf} from "./type.mjs";

/**
 * The environments `detectRuntime` can report.
 *
 * @category env
 */
export type RuntimeEnv = "bun" | "node" | "browser" | "unknown";

/**
 * Checks global variables to identify Bun, Node.js or a browser.
 * If no check succeeds, the result is `unknown`.
 *
 * @category env
 */
export function detectRuntime(): RuntimeEnv {
    if (typeof globalThis.Bun !== "undefined") return "bun";
    if (typeof globalThis.process !== "undefined" && typeof globalThis.process.versions?.node !== "undefined") {
        return "node";
    }

    if (Reflect.has(globalThis, "window")) {
        return "browser";
    }

    return "unknown";
}

/**
 * The validated environment variables and the `get` and `pick` methods.
 *
 * @category env
 */
export type EnvRegistry<T extends Dict<string>> = T & {
    get<K extends KeyOf<T, string>>(key: K): T[K];
    pick<K extends KeyOf<T, string>>(keys: K[]): Pick<T, K>;
};

/**
 * A rule for each required variable.
 * The rule is `true` or a default string.
 *
 * @category env
 */
export type EnvRuleList<T extends Dict<string>> = {
    [K in RequiresKeysOf<T, string>]: HasUndefined<T[K]> extends true ? never : true | string;
};

/**
 * Checks the environment variables and returns a typed registry.
 * Defaults apply only to absent keys.
 * If required values are absent or blank, `AssertionException` lists the affected variables.
 *
 * @category env
 * @example createStrict<{PORT: string}>({PORT: "3000"})
 */
export function createStrict<T extends Dict<string>>(requires: EnvRuleList<T>, payload?: Partial<T>): EnvRegistry<T> {
    const env = {...(payload ?? process.env)} as Dict<string>;
    const failed: string[] = [];
    for (const [required, defaultValue] of object.toEntries(requires)) {
        if (!object.hasKeyOf(env, required)) {
            if (is(defaultValue, "string")) {
                env[required] = defaultValue;
            }
        }

        if (isBlank(env[required])) {
            failed.push(required);
        }
    }

    assert(failed.length === 0, `Variables should be defined: ${failed.join(", ")}`);

    return {
        ...env,
        get: (key) => env[key],
        pick: (keys) => {
            return object.fromEntries(keys.map((key) => [key, env[key]]));
        },
    } as EnvRegistry<T>;
}
