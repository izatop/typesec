import {Client} from "./class/Client.mjs";
import type {Domain, IClientProtocol} from "./interfaces.mjs";

/**
 * Creates a client that sends typed queries to a backend through a protocol.
 * For HTTP, use `ClientFetchProtocol`. To send queries in the same process, use `Backend.query`.
 *
 * @category rpc
 * @example
 * const api = client(TestDomain, new ClientFetchProtocol("/rpc"));
 * const {strings} = await api.query({strings: {count: ["abc"]}});
 */
export function client<TDomain extends Domain<any, any>>(domain: TDomain, protocol: IClientProtocol): Client<TDomain> {
    return new Client(domain, protocol);
}
