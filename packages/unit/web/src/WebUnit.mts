import {heartbeat, use} from "@typesec/runtime";
import {ApplicationException, type TaskResult} from "@typesec/the";
import {wrap} from "@typesec/tracer";
import {RunnableAbstract, type RunnableMeta, type RunningContext} from "@typesec/unit";
import type {BunRequest} from "bun";

import {pipe} from "./pipelines.mts";
import {assignCatchAll, createRoutes, type LoadedRoute, loadRoutes, type RouteTable} from "./routes.mts";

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
 * @category unit
 * @example unit(WebUnit, {indexer: index(import.meta), environment: {}})
 */
export class WebUnit extends RunnableAbstract<RunnableMeta> {
    readonly #logger = wrap(this);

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

            throw new ApplicationException(`Failed to handle ${request.method} ${request.url}`, {
                cause,
            });
        }
    }
}
