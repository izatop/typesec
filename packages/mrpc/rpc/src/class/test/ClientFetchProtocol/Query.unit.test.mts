import {describe, expect, spyOn, test} from "bun:test";

import {ClientFetchProtocol, ClientURLStore} from "../../../index.mjs";

describe("ClientFetchProtocol", () => {
    const url = "https://example.test/rpc";

    test("posts the query and preserves the protocol error from a successful HTTP response", async () => {
        const protocol = new ClientFetchProtocol(new ClientURLStore(url));
        const query = {strings: {count: ["abc"]}};
        const response = {code: 409, data: null, reason: {message: "Conflict", issues: []}};

        using send = spyOn(globalThis, "fetch").mockResolvedValue(Response.json(response));

        const result = await protocol.query({query});

        expect(send).toHaveBeenCalledWith(url, {
            method: "POST",
            headers: {accept: "application/json", "content-type": "application/json"},
            body: JSON.stringify(query),
        });
        expect(result).toEqual(response);
    });

    test("reports HTTP 503 without reading the response body", async () => {
        const protocol = new ClientFetchProtocol(url);
        const response = new Response("offline", {status: 503, statusText: "Unavailable"});

        using send = spyOn(globalThis, "fetch").mockResolvedValue(response);

        const result = await protocol.query({query: {}});

        expect(send).toHaveBeenCalledTimes(1);
        expect(result).toEqual({
            code: 503,
            data: null,
            reason: {message: expect.stringContaining("Unavailable"), issues: []},
        });
        expect(response.bodyUsed).toBeFalse();
    });

    test("returns an error reason and null data for a JSON array", async () => {
        const protocol = new ClientFetchProtocol(url);

        using send = spyOn(globalThis, "fetch").mockResolvedValue(Response.json([]));

        const result = await protocol.query({query: {}});

        expect(send).toHaveBeenCalledTimes(1);
        expect(result.reason?.message).toContain("Wrong response");
        expect(result.data).toBeNull();
    });
});
