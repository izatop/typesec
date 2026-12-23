import {describe, expect, it} from "bun:test";

import {ValidationException} from "@typesec/the";
import type {BunRequest} from "bun";

import {assignCatchAll, createRoutes, parseRoute} from "./routes.mts";

const entry = (path: string) => ({path, file: `${path}.mts`});
const methods = (...paths: string[]) => {
    const table = createRoutes(paths.map(entry).map(parseRoute), () => () => new Response());

    return Object.fromEntries(Object.entries(table).map(([pattern, handlers]) => [pattern, Object.keys(handlers)]));
};

describe("parseRoute", () => {
    it.each([
        ["index", "/", undefined, undefined],
        ["users/index", "/users", undefined, undefined],
        ["users/[id]/@delete", "/users/:id", "DELETE", undefined],
        ["shop/[org]/[...item]", "/shop/:org/*", undefined, "item"],
        ["[...path]/@options", "/*", "OPTIONS", "path"],
    ] as const)("converts %s", (path, pattern, method, catchAll) => {
        expect(parseRoute(entry(path))).toEqual({pattern, method, catchAll, file: `${path}.mts`});
    });

    it("rejects metadata", () => {
        expect(() => parseRoute(entry("users/@metadata"))).toThrow("contains metadata, not a route");
    });

    it("names the file and the reason in the error", () => {
        expect(() => parseRoute(entry("users/@gte"))).toThrow(/"users\/@gte\.mts":\n"@gte" is not a name/);
        expect(() => parseRoute(entry("[...path]/edit"))).toThrow(/"\[\.\.\.path\]\/edit" continues after/);
    });
});

describe("createRoutes", () => {
    it("leaves HEAD to GET and OPTIONS to a catch-all route", () => {
        expect(methods("users/@get")).toEqual({"/users": ["GET", "POST", "PUT", "PATCH", "DELETE"]});
        expect(methods("users")).toEqual({"/users": ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]});
    });

    it("does not reject methods of a catch-all route", () => {
        expect(methods("[...path]/@options")).toEqual({"/*": ["OPTIONS"]});
    });

    it("rejects files that handle the same requests", () => {
        expect(() => methods("users", "users/index")).toThrow("handle the same requests");
        expect(() => methods("users/[id]/@get", "users/[name]/@post")).toThrow("different names for one parameter");
    });

    it("calls the handler of the file for the method and rejects other methods", async () => {
        const table = createRoutes(
            ["users/@get", "users/@post", "tags", "tags/@get"].map(entry).map(parseRoute),
            ({file}) => {
                return () => new Response(file);
            },
        );
        const send = async (path: string, method: "GET" | "POST" | "DELETE") =>
            table[path]?.[method]?.(new Request("http://localhost") as BunRequest);

        expect(await (await send("/users", "GET"))?.text()).toBe("users/@get.mts");
        expect(await (await send("/users", "POST"))?.text()).toBe("users/@post.mts");
        expect(await (await send("/tags", "GET"))?.text()).toBe("tags/@get.mts");
        expect(await (await send("/tags", "DELETE"))?.text()).toBe("tags.mts");

        const rejected = await send("/users", "DELETE");
        expect(rejected?.status).toBe(405);
        expect(rejected?.headers.get("allow")).toBe("GET, HEAD, POST");
    });
});

describe("assignCatchAll", () => {
    const assign = (path: string, url: string, params: Record<string, string> = {}) => {
        const request = Object.assign(new Request(`http://localhost${url}`), {params}) as BunRequest;
        assignCatchAll(request, parseRoute(entry(path)));

        return request.params;
    };

    it("adds the decoded rest of the path and keeps other parameters", () => {
        expect(assign("[...path]", "/a/b%20c?tab=1")).toEqual({path: "a/b c"});
        expect(assign("shop/[org]/[...item]", "/shop/x/a/b", {org: "x"})).toEqual({org: "x", item: "a/b"});
    });

    it("rejects an invalid escape sequence", () => {
        expect(() => assign("[...path]", "/a/%zz")).toThrow(ValidationException);
    });

    it("does not change the parameters of other routes", () => {
        expect(assign("users/[id]", "/users/1", {id: "1"})).toEqual({id: "1"});
    });
});
