import {describe, expect, it, mock} from "bun:test";

import {runtime} from "@typesec/runtime";
import {ApplicationException, AssertionException} from "@typesec/the";

import {resolve, resource} from "./resource.mjs";
import {ResourceRegistry} from "./resource/ResourceRegistry.mjs";

describe("resource()", () => {
    it("runs the default factory lazily and shares its result across both lookup keys", async () => {
        let calls = 0;
        const create = () => ++calls;
        const counter = resource(create);

        expect(calls).toBe(0);
        expect(await resolve(counter)).toBe(1);
        expect(await resolve(create)).toBe(1);
        expect(calls).toBe(1);
    });

    it("shares pending work and caches an undefined result", async () => {
        const pending = Promise.withResolvers<void>();
        let calls = 0;
        const container = resource(() => {
            calls++;
            return pending.promise;
        }, "persistent");

        const first = resolve(container);
        const second = resolve(container);
        expect(calls).toBe(1);

        pending.resolve();
        expect(await Promise.all([first, second])).toEqual([undefined, undefined]);
        expect(await resolve(container)).toBeUndefined();
        expect(calls).toBe(1);
    });

    it("retries a failed persistent factory and keeps the first success", async () => {
        const error = new Error("offline");
        let calls = 0;
        const container = resource(() => {
            if (++calls === 1) throw error;
            return calls;
        });

        await expect(resolve(container)).rejects.toBe(error);
        expect(await resolve(container)).toBe(2);
        expect(await resolve(container)).toBe(2);
    });

    it("retries a rejected factory and creates a fresh result on each resolution", async () => {
        const error = new Error("offline");
        let calls = 0;
        const counter = resource(async () => {
            if (++calls === 1) throw error;
            return calls;
        }, "factory");

        await expect(resolve(counter)).rejects.toBe(error);
        expect(await resolve(counter)).toBe(2);
        expect(await resolve(counter)).toBe(3);
    });

    it("shares the instance from static persist between class and container lookups", async () => {
        class Session {
            static persist() {
                return new this();
            }
        }

        const container = resource(Session);
        const session = await resolve(Session);

        expect(session).toBeInstanceOf(Session);
        expect(await resolve(container)).toBe(session);
    });

    it("returns a distinct instance on each lookup with a static factory", async () => {
        class Session {
            static async factory() {
                return new this();
            }
        }

        resource(Session);
        const first = await resolve(Session);
        const second = await resolve(Session);

        expect(first).toBeInstanceOf(Session);
        expect(second).toBeInstanceOf(Session);
        expect(second).not.toBe(first);
    });

    it("throws synchronously for missing and duplicate registrations", async () => {
        const create = () => ({});
        expect(() => resolve(create)).toThrow(AssertionException);

        const original = resource(create);
        expect(() => resource(create, "factory")).toThrow(AssertionException);
        expect(await resolve(create)).toBe(await original.resolve());
    });

    it("rejects constructible functions without a static strategy", () => {
        function create() {
            return 1;
        }

        expect(() => resource(create)).toThrow(ApplicationException);
    });

    it("rejects unknown strategies before registration", () => {
        const create = () => 1;

        // @ts-expect-error Check an invalid strategy from an untyped caller.
        expect(() => resource(create, "unknown")).toThrow(ApplicationException);
        expect(() => resolve(create)).toThrow(AssertionException);
    });
});

describe("ResourceRegistry", () => {
    it("resolves the same factory separately in the task and runtime registries", async () => {
        await using task = runtime().spawn();
        const registry = ResourceRegistry.use(task);
        const create = () => ({});
        const local = registry.createFactory(create);

        await task.with(async () => {
            expect(ResourceRegistry.use()).toBe(registry);
            expect(() => resolve(create)).toThrow(AssertionException);

            const shared = resource(create);
            expect(await resolve(create)).toBe(await shared.resolve());
            expect(await registry.resolve(create)).not.toBe(await resolve(create));
            expect(await resolve(local)).toBe(await registry.resolve(create));
        });
    });

    it("keeps runtime resources alive when the registering task closes", async () => {
        let releases = 0;
        const create = () => ({
            [Symbol.dispose]() {
                releases++;
            },
        });

        await using child = runtime().spawn();
        const shared = await child.with(() => resource(create));
        const value = await child.with(() => resolve(create));

        await child.disposeAsync();
        expect(releases).toBe(0);
        expect(await resolve(create)).toBe(value);

        await shared.disposeAsync();
        expect(releases).toBe(1);
    });

    it("disposes each distinct sync and async resource once when the task closes", async () => {
        const disposed: string[] = [];
        const shared = {
            [Symbol.dispose]() {
                disposed.push("shared");
            },
        };

        {
            await using task = runtime().spawn();
            const registry = ResourceRegistry.use(task);
            const sync = registry.createFactory(() => shared, "factory");
            let calls = 0;
            const asyncContainer = registry.createFactory(() => {
                const name = String(++calls);
                return {
                    async [Symbol.asyncDispose]() {
                        await Promise.resolve();
                        disposed.push(name);
                    },
                };
            }, "factory");

            await sync.resolve();
            await sync.resolve();
            await asyncContainer.resolve();
            await asyncContainer.resolve();
            expect(disposed).toEqual([]);
        }

        expect(disposed.sort()).toEqual(["1", "2", "shared"]);
    });
});

describe("ResourceContainer disposal", () => {
    it.each(["persistent", "factory"] as const)("rejects new requests after disposal with %s", async (strategy) => {
        let calls = 0;
        const container = resource(() => ++calls, strategy);

        await container.resolve();
        await container.disposeAsync();

        await expect(container.resolve()).rejects.toThrow("Resource container has been disposed");
        expect(calls).toBe(1);
    });

    it("releases a resource once if its factory finishes after disposal", async () => {
        const pending = Promise.withResolvers<Disposable>();
        let releases = 0;
        const container = resource(() => pending.promise);
        const requests = Promise.allSettled([container.resolve(), container.resolve()]);

        await container.disposeAsync();
        pending.resolve({[Symbol.dispose]: () => void releases++});

        expect((await requests).map(({status}) => status)).toEqual(["rejected", "rejected"]);
        expect(releases).toBe(1);
    });

    it("waits for the other cleanups if one of them fails", async () => {
        const error = new Error("busy");
        const pending = Promise.withResolvers<void>();
        const settled = mock();
        const resources = [
            {
                [Symbol.dispose]() {
                    throw error;
                },
            },
            {
                [Symbol.asyncDispose]: () => pending.promise,
            },
        ];

        const container = resource(() => resources.shift(), "factory");

        await container.resolve();
        await container.resolve();

        const disposal = container.disposeAsync();
        disposal.catch(settled);

        await new Promise((resolve) => setImmediate(resolve));
        expect(settled).not.toHaveBeenCalled();

        pending.resolve();
        await expect(disposal).rejects.toBe(error);
    });

    it("reports all cleanup failures together", async () => {
        const errors = [new Error("first"), new Error("second")];
        const failures = errors.values();
        const container = resource(() => {
            const error = failures.next().value;

            return {
                [Symbol.dispose]() {
                    throw error;
                },
            };
        }, "factory");

        await container.resolve();
        await container.resolve();

        await expect(container.disposeAsync()).rejects.toMatchObject({errors});
    });
});
