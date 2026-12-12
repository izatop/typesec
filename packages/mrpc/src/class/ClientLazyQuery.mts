import type {Rec} from "@typesec/the/type";

import type {ClientQuery, ClientResult} from "../index.mjs";
import type {Domain} from "../interfaces.mjs";
import type {Client} from "./Client.mjs";

/**
 * A query that the client can send later.
 * Call `query` to send it.
 *
 * @category rpc
 */
export class ClientLazyQuery<
    TDomain extends Domain<string, Rec<string, unknown>>,
    Q extends ClientQuery<Domain.Infer<TDomain>>,
> {
    readonly #client: Client<TDomain>;

    readonly #query: Q;

    constructor(client: Client<TDomain>, query: Q) {
        this.#client = client;
        this.#query = query;
    }

    /**
     * Sends the query.
     *
     * @category rpc
     */
    public query(): Promise<ClientResult<Domain.Infer<TDomain>, Q>> {
        return this.#client.query(this.#query);
    }
}
