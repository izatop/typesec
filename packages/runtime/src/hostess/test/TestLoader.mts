import {assert, AssertionException} from "@typesec/the";

const paths: string[] = [];

export const TestLoader = {
    async imports<T extends WeakKey>(pending: Promise<T>): Promise<T> {
        const resolved = await pending;
        const [path] = Object.entries(require.cache).find(([, entry]) => entry?.exports === resolved) ?? [];
        assert(path, new AssertionException("Unexpected error"));
        paths.push(path);

        return resolved;
    },
    clear() {
        for (const path of paths.splice(0, paths.length)) {
            delete require.cache[path];
        }
    },
};
