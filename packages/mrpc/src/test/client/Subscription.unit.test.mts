import {describe, expect, spyOn, test} from "bun:test";

import {client} from "../../client.mjs";
import {MyBackend} from "../backend.mjs";
import {ClientTestProtocol} from "../ClientTestProtocol.mjs";
import {TestDomain} from "../domain.mjs";

describe("Subscription queries", () => {
    const input = {chars: ["a", "b", "c"], max: 2};

    test("returns a count alongside a stream and keeps two subscriptions independent", async () => {
        const protocol = new ClientTestProtocol();
        const api = client(TestDomain, protocol);

        const first = await api.query({strings: {count: ["abc"], generator: [input]}});
        const second = await api.lazy({strings: {generator: [{...input, max: 1}]}}).query();

        expect(first.strings.count).toBe(3);
        expect(await first.strings.generator.next()).toEqual({value: "a", done: false});
        expect(await Array.fromAsync(second.strings.generator)).toEqual(["a"]);
        expect(await Array.fromAsync(first.strings.generator)).toEqual(["b"]);
    });

    test("returns a nested stream limited to the requested number of characters", async () => {
        const result = await MyBackend.query(Math, {strings: {generator: [input]}});

        expect(await Array.fromAsync(result.strings.generator)).toEqual(["a", "b"]);
    });

    test("rejects reuse of a subscription ID and stops iteration on return", async () => {
        const protocol = new ClientTestProtocol();
        const api = client(TestDomain, protocol);

        using subscribe = spyOn(protocol, "subscribe");

        const {strings} = await api.query({strings: {generator: [input]}});
        const [id] = subscribe.mock.calls[0]!;

        expect(() => protocol.subscribe(id)).toThrow("Unknown subscription");
        expect(await strings.generator.next()).toEqual({value: "a", done: false});
        await strings.generator.return?.();
        expect((await strings.generator.next()).done).toBeTrue();
    });

    test("rejects unsupported subscriptions and null stream IDs", async () => {
        const query = {strings: {generator: [input] as [typeof input]}};
        const unsupported = client(TestDomain, {
            query: async () => ({code: 200, data: {strings: {generator: "id"}}}),
        });
        const invalid = client(TestDomain, {
            query: async () => ({code: 200, data: {strings: {generator: null}}}),
        });

        await expect(MyBackend.execute(Math, query)).rejects.toThrow("Transport does not support subscriptions");
        await expect(unsupported.query(query)).rejects.toThrow("Transport does not support subscriptions");
        await expect(invalid.query(query)).rejects.toThrow("Invalid subscription ID");
    });

    test("accepts an async iterable whose iterator only implements next", async () => {
        const api = client(TestDomain, {
            query: async () => ({code: 200, data: {strings: {generator: "stream"}}}),
            subscribe: () => ({
                [Symbol.asyncIterator]() {
                    const values = ["a", "b"].values();
                    return {next: async () => values.next()};
                },
            }),
        });

        const {strings} = await api.query({strings: {generator: [input]}});

        expect(await Array.fromAsync(strings.generator)).toEqual(["a", "b"]);
    });
});
