import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {ListenSchema, type Method, type PathSegment, RoutePathSchema} from "./schema.mts";

describe("RoutePathSchema", () => {
    const users = {type: "static", name: "users"} as const;
    const id = {type: "parameter", name: "id"} as const;
    const path = {type: "catchAll", name: "path"} as const;

    it.each([
        ["index", [{type: "index"}]],
        ["users/index", [users, {type: "index"}]],
        ["[...path]/index", [path, {type: "index"}]],
        ["@get", [{type: "method", method: "GET"}]],
        ["users", [users]],
        ["users/@post", [users, {type: "method", method: "POST"}]],
        ["users/@metadata", [users, {type: "metadata"}]],
        ["users/[id]", [users, id]],
        ["users/[id]/[...path]", [users, id, path]],
        ["[...path]/@options", [path, {type: "method", method: "OPTIONS"}]],
        [
            ".well-known/security.txt",
            [
                {type: "static", name: ".well-known"},
                {type: "static", name: "security.txt"},
            ],
        ],
        ["reindex", [{type: "static", name: "reindex"}]],
    ] satisfies [string, PathSegment[]][])("converts %s", (source, segments) => {
        expect(RoutePathSchema.parse(source)).toEqual(segments);
    });

    it("narrows a segment by its type", () => {
        const [segment] = RoutePathSchema.parse("@get");

        if (segment?.type !== "method") {
            throw new Error("Expected a method");
        }

        expect(isXEqualToY<typeof segment.method, Method>(true)).toBe(true);
        expect(segment.method).toBe("GET");
    });

    it.each([
        "",
        "/users",
        "users/",
        "users//posts",
        "users/@gte",
        "users/@GET",
        "users/@get/posts",
        "users/@get/index",
        "index/@get",
        "index/users",
        "users/@get/@post",
        "users.@get",
        "users@get",
        "@team/index",
        ":id",
        "*",
        "users/[id",
        "[]",
        "[[id]]",
        "[user-id]",
        "[id].json",
        "[...path]/edit",
        "[...path]/index/@get",
    ])("rejects %p", (path) => {
        expect(() => RoutePathSchema.parse(path)).toThrow(z.ZodError);
    });

    it.each([
        ["@get/users", '"@get/users" uses a method, @metadata or index as a directory'],
        ["users/@get/@post", '"users/@get/@post" uses a method, @metadata or index as a directory'],
        ["index/users", '"index/users" uses a method, @metadata or index as a directory'],
        ["[...path]/edit", '"[...path]/edit" continues after [...name]'],
        ["[...path]/index.html", '"[...path]/index.html" continues after [...name]'],
        ["users/@gte", '"@gte" is not a name'],
    ])("explains why %s is invalid", (path, message) => {
        const {error} = RoutePathSchema.safeParse(path);

        expect(error?.issues).toHaveLength(1);
        expect(error?.issues[0]?.message).toStartWith(message);
    });
});

describe("ListenSchema", () => {
    it.each([
        [undefined, {}],
        ["0", {port: 0}],
        ["65535", {port: 65535}],
        [":8080", {port: 8080}],
        ["localhost:3000", {hostname: "localhost", port: 3000}],
        ["127.0.0.1:0", {hostname: "127.0.0.1", port: 0}],
        ["[::1]:9000", {hostname: "::1", port: 9000}],
        ["/tmp/app.sock", {unix: "/tmp/app.sock"}],
        ["unix:/tmp/app.sock", {unix: "/tmp/app.sock"}],
    ] as const)("parses LISTEN %s", (value, options) => {
        expect(ListenSchema.parse(value)).toEqual(options);
    });

    it.each([
        "",
        "-1",
        "65536",
        "host:65536",
        "[::1]:65536",
        "/tmp/bad\0path",
        "3.5",
        "localhost",
        "bad host:80",
        "host:",
        "[bad]:42",
        "::1:80",
        "unix:",
        "unix:relative",
        "http://localhost:80",
    ])("rejects invalid LISTEN %s", (value) => {
        expect(() => ListenSchema.parse(value)).toThrow("LISTEN");
    });
});
