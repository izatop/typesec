import type {Rec} from "@typesec/the/type";

import type {ClientQuery, ClientResult} from "../index.mjs";
import type {Domain} from "../interfaces.mjs";
import type {Client} from "./Client.mjs";

/**
 * Stores a query that the client can send later, more than once.
 * To create the query, use `Client.lazy`.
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
     * Sends the stored query and returns the decoded result.
     * Each call sends a new request.
     *
     * @category rpc
     */
    public query(): Promise<ClientResult<Domain.Infer<TDomain>, Q>> {
        return this.#client.query(this.#query);
    }
}
