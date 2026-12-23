import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {type Method, type PathSegment, RoutePathSchema} from "./schema.mts";

describe("RoutePathSchema", () => {
    const users = {type: "static", weight: 0, name: "users"} as const;
    const id = {type: "parameter", weight: 0, name: "id"} as const;
    const path = {type: "catchAll", weight: 1, name: "path"} as const;

    it.each([
        ["index", [{type: "index", weight: 2}]],
        ["users/index", [users, {type: "index", weight: 2}]],
        ["[...path]/index", [path, {type: "index", weight: 2}]],
        ["@get", [{type: "method", weight: 2, method: "GET"}]],
        ["users", [users]],
        ["users/@post", [users, {type: "method", weight: 2, method: "POST"}]],
        ["users/@metadata", [users, {type: "metadata", weight: 2}]],
        ["users/[id]", [users, id]],
        ["users/[id]/[...path]", [users, id, path]],
        ["[...path]/@options", [path, {type: "method", weight: 2, method: "OPTIONS"}]],
        [
            ".well-known/security.txt",
            [
                {type: "static", weight: 0, name: ".well-known"},
                {type: "static", weight: 0, name: "security.txt"},
            ],
        ],
        ["reindex", [{type: "static", weight: 0, name: "reindex"}]],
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
});
