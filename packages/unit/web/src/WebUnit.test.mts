import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import {type BunRequest, CookieMap} from "bun";
import z from "zod";

import {inout} from "./pipelines.mts";
import {web} from "./test/web.mts";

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
        expect(() => incomplete.run(request)).toThrow(z.ZodError);
    });
});
