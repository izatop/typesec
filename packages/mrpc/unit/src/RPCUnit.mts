import {STATUS_CODES} from "node:http";

import type {Backend, ProtocolResponse} from "@mrpc/rpc";
import {AssertionException, type Promisify, type Rec} from "@typesec/the";
import {wrap} from "@typesec/tracer";
import {type RoutePipeline, type WebEnv, WebUnit} from "@unit/web";
import type {BunRequest} from "bun";
import z from "zod";

import {createQuerySchema, QueryException, readQuery} from "./query.mts";

/**
 * Describes a web unit that serves MRPC backends over HTTP.
 * It handles the same route files as `WebUnit`. A file that exports the result of `serve` answers the queries of
 * an MRPC client at its path. A file that exports a pipeline created with `pipe` is an ordinary route.
 *
 * @category unit
 * @example unit(RPCUnit, {indexer: index(import.meta)})
 * @see WebUnit
 */
export class RPCUnit<TEnv extends WebEnv = WebEnv> extends WebUnit<TEnv> {
    readonly #logger = wrap(this);

    /**
     * Creates a route pipeline that runs the queries of `ClientFetchProtocol` on a backend.
     * Export the pipeline by default from an `@post.mts` file.
     * The function `context` creates the context of the procedures from the request. It runs before the unit
     * reads the query.
     *
     * The unit validates the complete query before it runs the first procedure. Thus each input schema runs twice.
     * The unit rejects a query that selects a subscription.
     *
     * If the query fails, the HTTP status is still 200. The client throws a `ClientError` with the code that
     * `WebUnit` gives to the class of the error. The response contains issues only if the query is invalid.
     * The unit logs the cause of each error.
     *
     * @category unit
     * @example
     * // routes/rpc/@post.mts
     * export default rpc.serve(textBackend, (request) => ({language: request.headers.get("accept-language")}));
     */
    public serve<TContext>(
        backend: Backend<TContext, any, any>,
        context: (request: BunRequest) => Promisify<TContext>,
    ): RoutePipeline {
        const schema = createQuerySchema(backend.domain.root);

        return this.pipe(async (request) => {
            try {
                const procedureContext = await context(request);
                const query = await readQuery(request, schema);
                const data = await execute(backend, procedureContext, query);

                return Response.json({code: 200, data} satisfies ProtocolResponse);
            } catch (cause) {
                this.#logger.error("%s: %s\n%o", request.method, request.url, cause);

                return this.createFailure(cause);
            }
        });
    }

    private createFailure(cause: unknown): Response {
        const {status, headers} = this.createErrorResponse(cause);
        const failure: ProtocolResponse = {
            code: status,
            data: null,
            reason: {
                message: STATUS_CODES[status] ?? "Unknown error",
                issues: cause instanceof QueryException ? cause.issues : [],
            },
        };

        return Response.json(failure, {headers});
    }
}

async function execute<TContext>(
    backend: Backend<TContext, any, any>,
    context: TContext,
    query: unknown,
): Promise<Rec> {
    try {
        return await backend.execute(context, query);
    } catch (cause) {
        // The query is already valid, so a `ZodError` is an error of the procedure and not of the client.
        if (cause instanceof z.ZodError) {
            throw new AssertionException("A procedure failed validation", {cause});
        }

        throw cause;
    }
}
