import {afterAll, beforeAll, beforeEach, describe, expect, it} from "bun:test";

import {client, ClientError, ClientFetchProtocol} from "@mrpc/rpc";
import {runtime} from "@typesec/runtime";

import {records} from "../backend.mjs";
import {UnitDomain} from "../domain.mjs";
import {rpc} from "../rpc.mjs";

describe("RPCUnit queries", () => {
    const controller = runtime().spawn("RPC");
    let finished: Promise<unknown>;
    let origin: string;

    beforeAll(async () => {
        finished = controller.with(() =>
            rpc.run({package: {}, env: rpc.resolveEnv({LISTEN: "127.0.0.1:0"}), path: "./"}),
        );
        const server = await Promise.race([rpc.server, finished.then(() => Promise.reject(new Error("Not started")))]);
        origin = server.url.origin;
    });

    beforeEach(() => {
        records.length = 0;
    });

    afterAll(async () => {
        await controller.disposeAsync();
        await finished;
    });

    const connect = () => client(UnitDomain, new ClientFetchProtocol(`${origin}/rpc`));

    const post = (query: unknown, headers: Record<string, string> = {}) =>
        fetch(`${origin}/rpc`, {
            method: "POST",
            body: JSON.stringify(query),
            headers: {"content-type": "application/json", ...headers},
        });

    it("runs several procedures in one query and decodes the results", async () => {
        const result = await connect().query({
            text: {count: ["abc"]},
            nextDay: [new Date("2026-01-01T00:00:00.000Z")],
        });

        expect(result).toEqual({text: {count: 3}, nextDay: new Date("2026-01-02T00:00:00.000Z")});
        expect(controller.size).toBe(0);
    });

    it("returns null from a procedure without a result", async () => {
        const result = await connect().query({record: ["first"]});

        expect(result.record).toBeNull();
        expect(records).toEqual(["first"]);
    });

    it("creates the context from the request", async () => {
        const response = await post({region: [null]}, {"x-region": "us"});

        expect(await response.json()).toEqual({code: 200, data: {region: "us"}});
    });

    it.each([
        ["missing", 404, "Not Found"],
        ["unpaid", 402, "Payment Required"],
        ["unexpected", 500, "Internal Server Error"],
        ["schema", 500, "Internal Server Error"],
        ["output", 500, "Internal Server Error"],
    ] as const)("reports the failure %s with the code %d and without details", async (input, code, message) => {
        const error = await connect()
            .query({fail: [input]})
            .catch((cause: unknown) => cause);

        expect(error).toBeInstanceOf(ClientError);
        expect(error).toMatchObject({code, message, issues: []});
    });

    it("tells the client when to try again", async () => {
        const response = await post({fail: ["limited"]});

        expect(response.status).toBe(200);
        expect(response.headers.get("retry-after")).toBe("2");
        expect(await response.json()).toMatchObject({code: 429, data: null});
    });

    it("runs no procedure if one input is invalid", async () => {
        const response = await post({record: ["first"], text: {count: [""]}});

        expect(await response.json()).toMatchObject({
            code: 400,
            data: null,
            reason: {message: "Bad Request", issues: [{path: "text.count.0"}]},
        });
        expect(records).toEqual([]);
    });

    it("creates the context before it reads the query", async () => {
        const response = await post({unknown: [1]}, {"x-region": "unknown"});

        expect(await response.json()).toEqual({
            code: 404,
            data: null,
            reason: {message: "Not Found", issues: []},
        });
    });

    it("rejects a subscription", async () => {
        const response = await post({text: {letters: ["abc"]}});

        expect(await response.json()).toMatchObject({code: 400, reason: {issues: [{path: "text.letters"}]}});
    });

    it("keeps the HTTP status of other routes and methods", async () => {
        const health = await fetch(`${origin}/health`);
        const read = await fetch(`${origin}/rpc`);

        expect(health.status).toBe(503);
        expect(read.status).toBe(405);
    });
});
