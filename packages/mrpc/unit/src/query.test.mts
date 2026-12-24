import {describe, expect, it} from "bun:test";

import {createQuerySchema, QueryException, readQuery} from "./query.mjs";
import {UnitDomain} from "./test/domain.mjs";

const schema = createQuerySchema(UnitDomain.root);

const post = (body: string, type = "application/json") =>
    new Request("http://localhost/rpc", {method: "POST", body, headers: {"content-type": type}});

describe("createQuerySchema", () => {
    it("accepts a part of the domain", () => {
        expect(schema.safeParse({text: {count: ["abc"]}}).success).toBeTrue();
        expect(schema.safeParse({}).success).toBeTrue();
    });

    it.each([
        ["an unknown procedure", {text: {missing: [1]}}],
        ["a name from the object prototype", {constructor: [1]}],
        ["an input without a tuple", {text: {count: "abc"}}],
        ["a tuple with two inputs", {text: {count: ["abc", "def"]}}],
        ["a tuple in place of a branch", {text: ["abc"]}],
        ["a subscription", {text: {letters: ["abc"]}}],
        ["an array", []],
    ])("rejects %s", (_name, query) => {
        expect(schema.safeParse(query).success).toBeFalse();
    });

    it("rejects a tree with other values", () => {
        expect(() => createQuerySchema({text: 1})).toThrow("only contracts");
    });
});

describe("readQuery", () => {
    it("returns the encoded query", async () => {
        const query = {nextDay: ["2026-01-01T00:00:00.000Z"]};

        const result = await readQuery(post(JSON.stringify(query), "Application/JSON; charset=utf-8"), schema);

        expect(result).toEqual(query);
    });

    it("rejects another content type and invalid JSON", async () => {
        await expect(readQuery(post("{}", "text/plain"), schema)).rejects.toThrow(QueryException);
        await expect(readQuery(post("{"), schema)).rejects.toThrow("not valid JSON");
    });
});
