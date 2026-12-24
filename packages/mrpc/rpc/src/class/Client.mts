import {assert} from "@typesec/the/assert";
import {fn} from "@typesec/the/fn";
import {object} from "@typesec/the/object";
import type {Rec} from "@typesec/the/type";
import z from "zod";

import type {ClientQuery, ClientResult} from "../index.mjs";
import type {Domain, IClientProtocol} from "../interfaces.mjs";
import {ClientError} from "./ClientError.mjs";
import {ClientLazyQuery} from "./ClientLazyQuery.mjs";
import {Contract} from "./Contract.mjs";

/**
 * Sends typed queries to a backend and decodes the results.
 * The client encodes the inputs and decodes the results with the contracts of the domain.
 * The protocol delivers the encoded query. To create a client, use `client`.
 *
 * @category rpc
 */
export class Client<TDomain extends Domain<string, Rec<string, unknown>>> {
    readonly #protocol: IClientProtocol;
    readonly #domain: TDomain;

    constructor(domain: TDomain, protocol: IClientProtocol) {
        this.#domain = domain;
        this.#protocol = protocol;
    }

    /**
     * Sends a query and returns the decoded result.
     * The promise rejects with a `ClientError` if the response contains a failure
     * and with a `ZodError` if an input or a result does not match its schema.
     *
     * @category rpc
     */
    public async query<Q extends ClientQuery<Domain.Infer<TDomain>>>(
        query: Q,
    ): Promise<ClientResult<Domain.Infer<TDomain>, Q>> {
        const response = await this.#protocol.query({
            query: this.#encode(this.#domain.root, query),
        });

        if (response.reason) {
            throw new ClientError(response.code, response.reason);
        }

        return this.#decode(this.#domain.root, response.data) as ClientResult<Domain.Infer<TDomain>, Q>;
    }

    /**
     * Creates a query that the client sends only when you call its `query` method.
     *
     * @category rpc
     */
    public lazy<Q extends ClientQuery<Domain.Infer<TDomain>>>(query: Q): ClientLazyQuery<TDomain, Q> {
        return new ClientLazyQuery(this, query);
    }

    #encode(node: unknown, input: unknown): unknown {
        if (object.isPlain(node) && object.isPlain(input)) {
            return object.reverseEntries<Rec>(
                object
                    .toEntries<Rec<string, unknown>>(input)
                    .map(([key, value]) => [key, this.#encode(node[key], value)]),
            );
        }

        assert(node instanceof Contract, "Wrong query");

        return z.encode(z.tuple([node.config.input]), input as [unknown]);
    }

    #decode(node: unknown, output: unknown): Rec<string, unknown> | null {
        if (object.isPlain(node) && object.isPlain(output)) {
            return object.reverseEntries<Rec>(
                object
                    .toEntries<Rec<string, unknown>>(output)
                    .map(([key, value]) => [key, this.#decode(node[key], value)]),
            );
        }

        assert(node instanceof Contract, "Wrong query");

        const schema = node.config.output;
        if ("subscriptionItem" in schema) {
            assert(typeof output === "string" && output.length > 0, "Invalid subscription ID");
            assert(this.#protocol.subscribe, "Transport does not support subscriptions");
            const stream = this.#protocol.subscribe(output);
            if (fn.isAsyncIterableIterator(stream)) {
                return schema.parse(stream);
            }

            return schema.parse(
                (async function* () {
                    yield* stream;
                })(),
            );
        }

        // A response always has a value: the backend sends `null` if a procedure returns `undefined`.
        if (output === null && schema.safeParse(undefined).success) {
            return null;
        }

        return z.parse(schema, output);
    }
}
