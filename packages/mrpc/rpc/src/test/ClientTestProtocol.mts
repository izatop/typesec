import {assert} from "@typesec/the/assert";

import type {IClientProtocol, ProtocolRequest, ProtocolResponse} from "../interfaces.mjs";
import {MyBackend} from "./backend.mjs";

export class ClientTestProtocol implements IClientProtocol {
    readonly #streams = new Map<string, AsyncIterableIterator<unknown>>();

    public async query({query}: ProtocolRequest): Promise<ProtocolResponse> {
        const data = await MyBackend.execute(Math, query, (stream) => {
            const id = crypto.randomUUID();
            this.#streams.set(id, stream);

            return id;
        });

        return {code: 200, data};
    }

    public subscribe(id: string): AsyncIterableIterator<unknown> {
        const stream = this.#streams.get(id);
        assert(stream, "Unknown subscription");
        this.#streams.delete(id);

        return stream;
    }
}
