import {describe, expect, spyOn, test} from "bun:test";

import {client} from "./client.mjs";
import {ClientError} from "./index.mjs";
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

    test("sends one request per lazy query call and none during setup", async () => {
        const protocol = new ClientTestProtocol();
        const api = client(TestDomain, protocol);

        using query = spyOn(protocol, "query");

        const lazy = api.lazy({strings: {count: ["abc"]}});

        expect(query).not.toHaveBeenCalled();

        expect(await lazy.query()).toEqual({strings: {count: 3}});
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
