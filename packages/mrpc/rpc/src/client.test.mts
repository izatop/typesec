import {describe, expect, spyOn, test} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import {client} from "./client.mjs";
import {backend, ClientError, contract, domain, procedure} from "./index.mjs";
import {ClientTestProtocol} from "./test/ClientTestProtocol.mjs";
import {TestDomain} from "./test/domain.mjs";

describe("Client", () => {
    test("returns the backend result under the requested nested field", async () => {
        const myClient = client(TestDomain, new ClientTestProtocol());

        const testString = "hello";
        const result = await myClient.query({
            strings: {
                count: [testString],
            },
        });

        expect(result).toEqual({strings: {count: testString.length}});
    });

    test("calls a procedure without an input schema with null", async () => {
        const api = client(TestDomain, new ClientTestProtocol());

        const {strings} = await api.query({strings: {async: [null]}});

        expect(isXEqualToY<typeof strings.async, number>(true)).toBeTrue();
        expect(strings.async).toBeNumber();
    });

    test("returns null from a procedure without a value", async () => {
        const contracts = {
            omitted: contract({}),
            nothing: contract({output: z.void()}),
            optional: contract({output: z.string().optional()}),
            nullish: contract({output: z.string().nullish()}),
        };
        const emptyDomain = domain("EmptyOutputs", contracts);
        const server = backend(emptyDomain, {
            omitted: procedure(contracts.omitted, () => undefined),
            nothing: procedure(contracts.nothing, () => undefined),
            optional: procedure(contracts.optional, () => undefined),
            nullish: procedure(contracts.nullish, () => null),
        });
        const api = client(emptyDomain, {
            query: async ({query}) => ({code: 200, data: await server.execute(undefined, query)}),
        });

        const result = await api.query({omitted: [null], nothing: [null], optional: [null], nullish: [null]});

        type Expected = {omitted: null; nothing: null; optional: string | null; nullish: string | null};
        expect(isXEqualToY<typeof result, Expected>(true)).toBeTrue();
        expect(result).toStrictEqual({omitted: null, nothing: null, optional: null, nullish: null});
    });

    test("rejects null if the output schema requires a value", async () => {
        const api = client(TestDomain, {query: async () => ({code: 200, data: {strings: {count: null}}})});

        await expect(api.query({strings: {count: ["abc"]}})).rejects.toThrow("received null");
    });

    test("sends one request per lazy query call and none during setup", async () => {
        const protocol = new ClientTestProtocol();
        const api = client(TestDomain, protocol);

        using query = spyOn(protocol, "query");

        const lazy = api.lazy({strings: {count: ["abc"]}});

        expect(query).not.toHaveBeenCalled();

        const result = await lazy.query();
        expect(isXEqualToY<typeof result, {strings: {count: number}}>(true)).toBeTrue();
        expect(result).toEqual({strings: {count: 3}});
        expect(query).toHaveBeenCalledWith({query: {strings: {count: ["abc"]}}});

        await lazy.query();

        expect(query).toHaveBeenCalledTimes(2);
    });

    test("exposes the response code and validation issues on ClientError", async () => {
        const issues = [{path: "strings.count", message: "Invalid argument"}];
        const protocol = new ClientTestProtocol();
        const api = client(TestDomain, protocol);

        using query = spyOn(protocol, "query").mockResolvedValueOnce({
            code: 422,
            data: null,
            reason: {message: "Invalid query", issues},
        });

        const result = api.query({strings: {count: [""]}});

        expect(query).toHaveBeenCalledTimes(1);
        await expect(result).rejects.toBeInstanceOf(ClientError);
        await expect(result).rejects.toMatchObject({message: "Invalid query", code: 422, issues});
    });
});
