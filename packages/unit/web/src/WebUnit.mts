import {use} from "@typesec/runtime";
import type {TaskResult} from "@typesec/the";
import {wrap} from "@typesec/tracer";
import {
    RunnableAbstract,
    type RunnableMeta,
    type RunningContext,
    type UnitConstructorArgs,
    type UnitMeta,
} from "@typesec/unit";
import {type BunRequest} from "bun";

import {DEFAULT_STATUSES, toHeaders, toStatus} from "./errors.mts";
import {pipe} from "./pipelines.mts";
import {assignCatchAll, createRoutes, type LoadedRoute, loadRoutes, type RouteTable} from "./routes.mts";
import {type ErrorStatuses, ErrorStatusesSchema, type WebEnv, WebEnvSchema} from "./schema.mts";

/**
 * Configures route discovery and the HTTP status codes for errors.
 * Set `environment.LISTEN` to override the listening address when the CLI starts the unit.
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
 * `WebEnvSchema` converts LISTEN and the default server passes the result to `Bun.serve`. Use a port, `host:port`, `[IPv6]:port`,
 * `unix:/path` or an absolute socket path. Port 0 requests a free port.
 * If LISTEN is absent, Bun selects the address. Invalid values prevent startup.
 *
 * Each indexed module must export a route pipeline by default. Start it with `web.pipe`
 * or extend a shared pipeline created with that method. Keep shared modules outside the route directory.
 *
 * - `users.mts` and `users/index.mts` handle `/users` for each method without a file of its own, except OPTIONS.
 * - `users/@get.mts` handles GET and, unless there is an explicit HEAD handler, HEAD.
 * - `users/[id].mts` puts the path segment in `request.params.id`.
 * - `files/[...path].mts` puts the rest of the path in `request.params.path`.
 * - `[...path]/@options.mts` handles OPTIONS for paths without a more specific OPTIONS handler.
 *
 * For a path without a wildcard or a fallback, unsupported methods other than OPTIONS get 405.
 * The router builds that response before the pipeline runs.
 *
 * If a step throws an error, the unit logs it and sends an empty response with the status code for its class:
 * 400 for `ZodError`, the usual code for each exception from `@typesec/the/errors`, such as 404 for
 * `NotFoundException`, and 500 for other errors.
 * A `RateLimitException` with `retryAfter` also adds the header `Retry-After`.
 * Subclasses have the code of their base class. To set the code of another class, use `statuses`.
 *
 * @category unit
 * @example const web = unit(WebUnit, {indexer})
 * @example const testWeb = unit(WebUnit, {indexer, environment: {LISTEN: () => "0"}})
 * @example unit(WebUnit, {indexer, statuses: {PaymentRequiredException: 402}})
 */
export class WebUnit<TEnv extends WebEnv = WebEnv> extends RunnableAbstract<WebUnitMeta, TEnv> {
    readonly #logger = wrap(this);
    readonly #statuses = ErrorStatusesSchema.parse({...DEFAULT_STATUSES, ...this.meta.statuses});

    /**
     * Uses `WebEnvSchema` for the environment. To declare variables, pass its extension through `super(meta, schema)`.
     *
     * @category unit
     */
    constructor(...args: UnitConstructorArgs<WebUnitMeta & UnitMeta, TEnv, WebEnv>) {
        const [meta, envSchema = WebEnvSchema] = args;
        super(...([meta, envSchema] as unknown as UnitConstructorArgs<WebUnitMeta & UnitMeta, TEnv>));
    }

    /**
     * Starts a route pipeline with the request from `Bun.serve`.
     * Use a shared first step for checks and response headers. Each call to `.pipe` creates
     * a new branch and keeps the previous pipeline unchanged. The final step must return
     * a `Response` or a promise of one. The unit checks the result when the route runs.
     *
     * @category unit
     * @example
     * const base = web.pipe((request) => ({request, headers: new Headers({"cache-control": "no-store"})}))
     * export default base.pipe(({request, headers}) => new Response(request.url, {headers}))
     */
    public readonly pipe = pipe;

    /**
     * Loads all routes and starts an HTTP server for them. The promise resolves when the current task is aborted,
     * for example by an exit signal, or disposed. The disposal of the task stops the server and waits for the
     * requests in progress.
     * The promise rejects before the server starts if a file name is invalid, two files handle the same requests,
     * a module fails to load, or its default export was not created with `pipe`. It also rejects if the task
     * is aborted or disposed while the routes load.
     *
     * @category unit
     */
    public async run(context: RunningContext<TEnv>): Promise<TaskResult> {
        const controller = use();
        const routes = await loadRoutes(this.meta.indexer.entries());

        // The task can end while the routes load. A disposed task cannot stop the server.
        controller.livenessAssertion();

        const server = this.createServer(context, routes);
        controller.defer(() => server.stop());

        return controller.heartbeat().watch(null);
    }

    protected createServer(context: RunningContext<TEnv>, routes: LoadedRoute[]): Bun.Server<unknown> {
        return Bun.serve({...context.env.LISTEN, routes: this.createRoutes(routes)});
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
     * Creates a new response when a route throws.
     * The default response has an empty body, the status for the error class and the error headers.
     * To add headers, call `super.createErrorResponse(cause)` and update the returned response.
     * Headers prepared by a pipeline are local to that pipeline. The router's 405 bypasses this method.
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
