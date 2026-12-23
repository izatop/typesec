import {heartbeat, use} from "@typesec/runtime";
import {ApplicationException, assert, AssertionException, object, type TaskResult} from "@typesec/the";
import {wrap} from "@typesec/tracer";
import {RunnableAbstract, type RunnableMeta, type RunningContext} from "@typesec/unit";
import type {BunRequest} from "bun";

import {inout, pipe} from "./pipelines.mts";
import {assignRest, createRoutes, type Route} from "./routes.mts";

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
     * Starts an HTTP server for the routes and stops it when the current task ends.
     * If a route file has an invalid name or conflicts with another file, the promise rejects.
     * The unit loads each route module on its first request.
     *
     * @category unit
     */
    public async run(context: RunningContext): Promise<TaskResult> {
        const hb = heartbeat();
        hb.use(this.createServer(context));

        return hb.watch(null);
    }

    protected createServer(_context: RunningContext): Bun.Server<unknown> {
        const routes = createRoutes(this.meta.indexer.entries(), (route) => (request) => this.handle(route, request));

        return Bun.serve({routes});
    }

    private async handle(route: Route, request: BunRequest): Promise<Response> {
        const date = new Date().toISOString();
        const uuid = Bun.randomUUIDv7();
        const requestId = `${date}: ${request.method} ${request.url} [${uuid}]`;
        this.#logger.info("%s: %s", request.method, request.url);

        try {
            await using controller = use().spawn(requestId);
            const result = await controller.with(async () => {
                const tryDefault = await import(route.file);
                assert(
                    object.is(tryDefault),
                    new AssertionException(`Route module "${route.file}" did not load as an object`),
                );

                assert(
                    object.has(tryDefault, "default"),
                    new AssertionException(`Route module "${route.file}" has no default export`),
                );

                assert(
                    inout.isOriginOf(tryDefault.default),
                    new AssertionException(
                        `Default export of route module "${route.file}" was not created with WebUnit.pipe`,
                    ),
                );

                assignRest(request, route);

                return tryDefault.default.run(request);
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
