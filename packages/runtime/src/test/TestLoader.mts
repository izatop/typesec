import {assert, AssertionException} from "@typesec/the";

const paths: string[] = [];

/**
 * Tracks test imports so their module cache entries can be cleared between test cases.
 *
 * @category runtime
 */
export const TestLoader = {
    /** Records the cache entry for a resolved import and returns its exports. */
    async imports<T extends WeakKey>(pending: Promise<T>): Promise<T> {
        const resolved = await pending;
        const [path] = Object.entries(require.cache).find(([, entry]) => entry?.exports === resolved) ?? [];
        assert(path, new AssertionException("No module in require.cache matches the imported exports"));
        paths.push(path);

        return resolved;
    },
    /** Evicts tracked modules so the next import evaluates them again. */
    clear() {
        for (const path of paths.splice(0, paths.length)) {
            delete require.cache[path];
        }
    },
};
