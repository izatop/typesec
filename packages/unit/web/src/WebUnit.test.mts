import {afterEach, beforeEach, describe, expect, it, spyOn} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

import {runtime} from "@typesec/runtime";
import {AssertionException} from "@typesec/the";
import {isXEqualToY} from "@typesec/the/test";
import {PathIndexer, unit, type UnitMeta} from "@typesec/unit";
import {type BunRequest, CookieMap} from "bun";
import z from "zod";

import {inout} from "./pipelines.mts";
import {WebEnvSchema} from "./schema.mts";
import {web} from "./test/web.mts";
import {WebUnit, type WebUnitMeta} from "./WebUnit.mts";

const plain = new Request("http://localhost/users");

/** `Bun.serve` adds these members to each request that it passes to a route. */
const request = Object.assign(plain.clone(), {params: {}, cookies: new CookieMap()}) as BunRequest;

describe("WebUnit", () => {
    it("passes the request to the first step and returns the response of the last one", async () => {
        const handle = web
            .pipe((request) => {
                return new URL(request.url).pathname;
            })
            .pipe((path) => new Response(path));

        const response = handle.run(request);

        expect(isXEqualToY<typeof response, Response>(true)).toBe(true);
        expect(await response.text()).toBe("/users");
    });

    it("returns a promise of the response after an asynchronous step", async () => {
        const handle = web.pipe(async (request) => request.url).pipe((url) => new Response(url));

        const response = handle.run(request);

        expect(isXEqualToY<typeof response, Promise<Response>>(true)).toBe(true);
        expect(await (await response).text()).toBe("http://localhost/users");
    });

    it("validates the request and the response", () => {
        const handle = web.pipe(() => new Response());
        const incomplete: unknown = web.pipe((request) => request.url);

        if (!inout.isOriginOf(incomplete)) {
            throw new Error("Expected a pipeline of the unit");
        }

        expect(() => handle.parse({url: "http://localhost/users"})).toThrow(z.ZodError);
        expect(() => handle.parse(plain)).toThrow(z.ZodError);
        expect(() => incomplete.run(request)).toThrow(AssertionException);
    });
});

describe("WebUnit statuses", () => {
    it("rejects a code that is not an error", () => {
        const {indexer} = web.meta;

        expect(() => unit(WebUnit, {indexer, statuses: {PaymentRequiredException: 200}})).toThrow(z.ZodError);
    });
});

describe("WebUnit.resolveEnv", () => {
    const ApiEnvSchema = WebEnvSchema.extend({LIMIT: z.coerce.number().default(10)});
    type ApiEnv = z.output<typeof ApiEnvSchema>;

    class ApiUnit extends WebUnit<ApiEnv> {
        constructor(meta: WebUnitMeta & UnitMeta) {
            super(meta, ApiEnvSchema);
        }
    }

    const indexer = new PathIndexer(import.meta);

    it("converts LISTEN and leaves the address to Bun if LISTEN is absent", () => {
        const absent = unit(WebUnit, {indexer, environment: {LISTEN: () => null}});

        expect(absent.resolveEnv().LISTEN).toEqual({});
        expect(absent.resolveEnv({LISTEN: "127.0.0.1:8080"}).LISTEN).toEqual({hostname: "127.0.0.1", port: 8080});
        expect(() => absent.resolveEnv({LISTEN: "somewhere"})).toThrow("Invalid LISTEN");
    });

    it("adds the variables of a subclass to the variables of a web unit", () => {
        const env = unit(ApiUnit, {indexer}).resolveEnv({LISTEN: "0", LIMIT: "25"});

        expect(env).toMatchObject({LISTEN: {port: 0}, LIMIT: 25});
    });
});

describe("WebUnit.run", () => {
    let dir: string;

    beforeEach(async () => {
        dir = await mkdtemp(join(tmpdir(), "web-unit-"));
    });

    afterEach(async () => {
        await rm(dir, {recursive: true, force: true});
    });

    const valid = `import {pipe} from ${JSON.stringify(import.meta.resolve("./pipelines.mts"))};
        export default pipe(() => new Response());`;

    it.each([
        ["has no default export", {"a.mts": "export const a = 1;"}, 'a.mts" has no default export'],
        [
            "exports another value",
            {"a.mts": "export default () => new Response();"},
            "was not created with WebUnit.pipe",
        ],
        ["throws while it loads", {"a.mts": 'throw new Error("Broken module");'}, "Broken module"],
        ["has an unknown method", {"@gte.mts": valid}, '@gte.mts"'],
        ["repeats another file", {"a.mts": valid, "a/index.mts": valid}, "handle the same requests"],
    ])("rejects before the server starts if a route %s", async (_case, files, message) => {
        for (const [name, source] of Object.entries(files)) {
            await Bun.write(join(dir, name), source);
        }

        const indexer = new PathIndexer({dir, path: join(dir, "@indexer.mts")} as ImportMeta);
        const broken = unit(WebUnit, {indexer});

        await expect(broken.run({package: {}, path: dir, env: broken.resolveEnv()})).rejects.toThrow(message);
    });
    it.each([
        {method: "abort", message: "Task aborted"},
        {method: "disposeAsync", message: "has been disposed"},
    ] as const)("does not start the server after $method while the routes load", async ({method, message}) => {
        await Bun.write(join(dir, "a.mts"), valid);

        const indexer = new PathIndexer({dir, path: join(dir, "@indexer.mts")} as ImportMeta);
        const web = unit(WebUnit, {indexer});
        using serve = spyOn(Bun, "serve");
        await using controller = runtime().spawn("Web");

        const finished = controller.with(() =>
            web.run({package: {}, path: dir, env: web.resolveEnv({LISTEN: "127.0.0.1:0"})}),
        );
        const rejection = expect(finished).rejects.toThrow(message);
        await controller[method]();

        await rejection;
        expect(serve).not.toHaveBeenCalled();
    });
});
