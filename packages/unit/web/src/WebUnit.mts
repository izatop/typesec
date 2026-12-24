import {heartbeat, use} from "@typesec/runtime";
import type {TaskResult} from "@typesec/the";
import {wrap} from "@typesec/tracer";
import {RunnableAbstract, type RunnableMeta, type RunningContext} from "@typesec/unit";
import type {BunRequest} from "bun";

import {DEFAULT_STATUSES, toHeaders, toStatus} from "./errors.mts";
import {pipe} from "./pipelines.mts";
import {assignCatchAll, createRoutes, type LoadedRoute, loadRoutes, type RouteTable} from "./routes.mts";
import {type ErrorStatuses, ErrorStatusesSchema} from "./schema.mts";

/**
 * The meta of a web unit.
 *
 * @category unit
 * @see WebUnit
 */
export type WebUnitMeta = RunnableMeta & {
    /** Adds status codes for error classes or replaces the default codes. */
    readonly statuses?: ErrorStatuses;
};

/**
 * Describes a web unit and creates pipelines for its requests.
 *
 * Each file that the indexer finds is a route. Its default export is a pipeline created with `pipe`:
 *
 * - `users.mts` and `users/index.mts` handle `/users` for each method without a file of its own, except OPTIONS.
 * - `users/@get.mts` handles only GET. Other methods without a file get the status 405.
 * - `users/[id].mts` puts the path segment in `request.params.id`.
 * - `files/[...path].mts` puts the rest of the path in `request.params.path`.
 * - `[...path]/@options.mts` handles OPTIONS for all paths without an `@options.mts` file of their own.
 *
 * If a step throws an error, the unit logs it and sends an empty response with the status code for its class:
 * 400 for `ZodError`, the usual code for each exception from `@typesec/the/errors`, such as 404 for
 * `NotFoundException`, and 500 for other errors.
 * A `RateLimitException` with `retryAfter` also adds the header `Retry-After`.
 * Subclasses have the code of their base class. To set the code of another class, use `statuses`.
 *
 * @category unit
 * @example unit(WebUnit, {indexer: index(import.meta), environment: {}})
 * @example unit(WebUnit, {indexer, environment: {}, statuses: {PaymentRequiredException: 402}})
 */
export class WebUnit extends RunnableAbstract<WebUnitMeta> {
    readonly #logger = wrap(this);
    readonly #statuses = ErrorStatusesSchema.parse({...DEFAULT_STATUSES, ...this.meta.statuses});

    /**
     * Starts a pipeline that accepts a request.
     * The first step receives the request, and the steps between can return any type.
     * You can call `run` only when the last step returns a `Response`.
     *
     * @category unit
     * @example export default web.pipe((request) => new Response(request.url))
     */
    public readonly pipe = pipe;

    /**
     * Loads all routes, starts an HTTP server for them and stops it when the current task ends.
     * The promise rejects before the server starts if a file name is invalid, two files handle the same requests,
     * a module fails to load, or its default export was not created with `pipe`.
     *
     * @category unit
     */
    public async run(context: RunningContext): Promise<TaskResult> {
        const routes = await loadRoutes(this.meta.indexer.entries());

        const hb = heartbeat();
        hb.use(this.createServer(context, routes));

        return hb.watch(null);
    }

    protected createServer(_context: RunningContext, routes: LoadedRoute[]): Bun.Server<unknown> {
        return Bun.serve({routes: this.createRoutes(routes)});
    }

    /**
     * Creates the `routes` option of `Bun.serve` from the loaded routes.
     * To add or change routes, override this method in a subclass.
     *
     * @category unit
     */
    protected createRoutes(routes: LoadedRoute[]): RouteTable {
        return createRoutes(routes, (route) => (request) => this.handle(route, request));
    }

    /**
     * Creates the response for an error: an empty body, the status code for the error class and the error headers.
     * To change the response to a failed route, override this method in a subclass.
     *
     * @category unit
     */
    protected createErrorResponse(cause: unknown): Response {
        return new Response(null, {status: toStatus(cause, this.#statuses), headers: toHeaders(cause)});
    }

    private async handle(route: LoadedRoute, request: BunRequest): Promise<Response> {
        const date = new Date().toISOString();
        const uuid = Bun.randomUUIDv7();
        const requestId = `${date}: ${request.method} ${request.url} [${uuid}]`;
        this.#logger.info("%s: %s", request.method, request.url);

        try {
            await using controller = use().spawn(requestId);
            const result = await controller.with(async () => {
                assignCatchAll(request, route);

                return route.pipeline.run(request);
            });

            return result;
        } catch (cause) {
            this.#logger.error("%s: %s\n%o", request.method, request.url, cause);

            return this.createErrorResponse(cause);
        }
    }
}
