import {useStore} from "@nanostores/react";
import {assert, type Fn} from "@typesec/the";
import {atom} from "nanostores";
import {useEffect} from "react";

type PendingState<T> =
    | {key?: string; state: "initial"}
    | {key: string; state: "pending"; value: Promise<T>}
    | {key: string; state: "done"; value: T}
    | {key: string; state: "failed"; reason: unknown};

/**
 * A hook that returns the result of an asynchronous function and can load it again.
 *
 * @category react
 * @see createUsePending
 */
export type UsePending<A extends any[], T> = {
    /** Returns the result. Suspends the component until the first result is ready and throws the error of a failed call. */
    (...args: A): T;
    /** Calls the function again and suspends the components that use the hook. */
    update(): void;
    update(...args: A): void;
    /** Calls the function again and keeps the previous result until the new one is ready. */
    lazy(): void;
    lazy(...args: A): void;
};

/**
 * The options of a hook that `createUsePending` creates.
 *
 * @category react
 */
export type CreateUsePendingOptions = {
    /** Runs after the last component with the hook unmounts. Call `reset` to discard a ready result. */
    unmount?: Fn<[reset: Fn<[], void>], void>;
    /** Loads the result again in the background if the arguments change. */
    watch?: boolean;
    /** The number of milliseconds between background calls while a component uses the hook. */
    reloadTimeout?: number;
    /** Reports the error of a failed background call to the component. By default, the hook keeps the last result. */
    strictBackgroundUpdate?: boolean;
};

function keyify(input: unknown): string {
    return JSON.stringify(input, (_, value) => (typeof value === "bigint" ? value.toString() : value));
}

/**
 * Creates a hook that suspends a component until an asynchronous function returns its result.
 * All components that use the hook share one result, even when their arguments differ.
 * Without arguments, `update` and `lazy` reuse the last foreground arguments.
 * Both throw if that call had no arguments.
 * If the arguments change, the hook loads the result again only with the option `watch`.
 * For the queries of an MRPC client, use `createQuery`.
 *
 * @category react
 * @example
 * const useLength = createUsePending(async (text: string) => text.length);
 * function Count() {
 *     return useLength("abc");
 * }
 * @see createQuery
 */
export function createUsePending<A extends any[], T>(
    initializer: Fn<A, Promise<T>>,
    options?: CreateUsePendingOptions,
): UsePending<A, T> {
    let latestArgs: A | [] = [];
    let refs = 0;

    const store = atom<PendingState<T>>({state: "initial", key: keyify(latestArgs)});

    const initialize = (...args: A) => {
        try {
            latestArgs = args;
            const pendingValue = initializer(...args);
            store.set({state: "pending", value: pendingValue, key: keyify(args)});

            pendingValue.then(
                (value) => store.set({state: "done", key: keyify(args), value}),
                (reason) => store.set({state: "failed", key: keyify(args), reason}),
            );

            return pendingValue;
        } catch (reason) {
            console.error("Error", reason);
        }
    };

    const backgroundUpdater = (...args: A) => {
        initializer(...args).then(
            (value) => store.set({state: "done", key: keyify(args), value}),
            (reason) => {
                if (options?.strictBackgroundUpdate) {
                    store.set({state: "failed", key: keyify(args), reason});
                }
            },
        );
    };

    const getLatestArgs = (args: A | [] = []): A => {
        if (args.length > 0) {
            return args as A;
        }

        assert(latestArgs.length > 0, "Wrong latest args");

        return latestArgs as A;
    };

    const usePending = (...args: A): T => {
        const key = keyify(args);
        const latest = useStore(store);

        useEffect(() => {
            let reloadTimer: ReturnType<typeof setInterval> | undefined;
            refs++;

            if (key !== latest.key && options?.watch) {
                backgroundUpdater(...args);
            }

            if (options?.reloadTimeout) {
                reloadTimer = setInterval(() => backgroundUpdater(...args), options.reloadTimeout);
            }

            return () => {
                clearInterval(reloadTimer);
                refs--;

                setTimeout(() => {
                    if (refs === 0) {
                        options?.unmount?.(() => {
                            if (store.get().state === "done") {
                                store.set({state: "initial"});
                            }
                        });
                    }
                });
            };
        }, [key, options?.reloadTimeout]);

        switch (latest.state) {
            case "initial":
                throw initialize(...args);

            case "pending":
                throw latest.value;

            case "done":
                return latest.value;

            case "failed":
                throw latest.reason;
        }
    };

    return Object.assign(usePending, {
        update: (...args: A | []) => {
            initialize(...getLatestArgs(args));
        },
        lazy: (...args: A | []) => {
            backgroundUpdater(...getLatestArgs(args));
        },
    });
}
