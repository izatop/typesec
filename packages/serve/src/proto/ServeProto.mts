import {hostname} from "node:os";
import path from "node:path";

import {dispose, runtime} from "@typesec/core";
import {toAsyncDisposable} from "@typesec/the/disposable";
import {wrap} from "@typesec/tracer";
import {getHandle, type MainArgs, ProtoAbstract} from "@typesec/unit";
import {type BunRequest, FileSystemRouter, type MatchedRoute, type Serve, type Server} from "bun";

import {ServeError} from "./ServeError.mjs";

/**
 * The request and the route that matches it.
 *
 * @category http
 */
export type ServeInput = {
    request: BunRequest;
    route: MatchedRoute;
};

/**
 * The server port, route paths, additional Bun routes and CORS settings.
 *
 * @category http
 */
export type ServeProtoConfig = {
    lookup: string[];
    routes?: Serve.Routes<unknown, string>;
    cors?: "auto-allow-any";
    port?: number;
};

/**
 * Runs an HTTP server with Bun.
 * Files in the `app` directory define routes.
 * For example, `user/[id].mts` handles `/user/42`.
 * A handler must return a `Response`.
 * The server uses the status code from `ServeError` or 500 for other errors.
 *
 * @category http
 * @category protocol
 */
export class ServeProto extends ProtoAbstract<ServeInput> {
    /**
     * The server configuration for this protocol.
     *
     * @category http
     */
    public static config: ServeProtoConfig = {lookup: ["/*"]};

    /**
     * The active servers for this protocol.
     * Tests and shutdown procedures can access this list.
     *
     * @category http
     */
    public static readonly instances: Server<undefined>[] = [];

    /**
     * An HTTP handler must return a `Response`.
     *
     * @category http
     */
    public static validate(value: unknown): value is Response {
        return value instanceof Response;
    }

    /**
     * Creates a router from the files in the `app` directory.
     *
     * @category http
     */
    public static createRouter(args: MainArgs): FileSystemRouter {
        return new FileSystemRouter({
            dir: path.resolve(args.path),
            style: "nextjs",
            fileExtensions: [".mts", ".mjs"],
        });
    }

    /**
     * Returns a subclass with the specified configuration.
     * Each application can use its own port and paths.
     *
     * @category http
     * @example ServeProto.configure({port: 8080, cors: "auto-allow-any"})
     */
    public static configure(config: Partial<ServeProtoConfig>): typeof ServeProto {
        return class ServeProtoConfigured extends this {
            public static override config = {...ServeProto.config, ...config};
        };
    }

    /**
     * Starts the server and keeps it active until the runtime sends an abort signal.
     *
     * @category http
     */
    public static async run(args: MainArgs): Promise<void> {
        const trace = wrap(this);

        const serverId = hostname();
        const xServiceId = "x-service-id";
        const staticHeaders: Record<string, string> = runtime.isNotProduction() ? {[xServiceId]: serverId} : {};

        await runtime.run(async () => {
            trace.info("run(%o)", args);

            const preload = this.preload(args);
            const router = this.createRouter(args);
            const routes: Serve.Routes<unknown, string> = this.config.routes ?? {};

            if (this.config.cors === "auto-allow-any") {
                staticHeaders["Access-Control-Allow-Origin"] = "*";
                routes["/**"] = {
                    OPTIONS: (ctx) => {
                        return new Response(null, {
                            status: 200,
                            headers: {
                                "Access-Control-Allow-Origin": "*",
                                "Access-Control-Allow-Methods": ctx.headers.get("access-control-request-method") ?? "",
                                "Access-Control-Allow-Headers": ctx.headers.get("access-control-request-headers") ?? "",
                            },
                        });
                    },
                };
            }

            const matcher = async (request: BunRequest) => {
                try {
                    const route = router.match(request);
                    trace.log("[ServeProto] fetch(%s): %s", request.url, route?.src ?? null);
                    if (route) {
                        const handle = getHandle(ServeProto, await import(route.filePath));

                        const response = await handle({request, route});
                        for (const [key, value] of Object.entries(staticHeaders)) {
                            response.headers.append(key, value);
                        }

                        return response;
                    }
                } catch (reason) {
                    trace.error(reason);
                    if (reason instanceof ServeError) {
                        trace.warn("[ServeProto] Server error", reason);

                        return new Response(reason.message, {status: reason.code, headers: staticHeaders});
                    }

                    if (reason instanceof Error) {
                        trace.warn("[ServeProto] Server error", reason);

                        return new Response(reason.message, {status: 500, headers: staticHeaders});
                    }

                    return new Response("Internal Server Error", {status: 500, headers: staticHeaders});
                }

                return new Response("Not found", {status: 404, headers: staticHeaders});
            };

            for (const path of this.config.lookup) {
                routes[path] = matcher;
            }

            const server = Bun.serve({
                routes,
                port: this.config.port ?? 3000,
                development: runtime.isDevelopment() ? {hmr: runtime.hmr} : false,
            });

            this.instances.push(server);

            const res = await args.ready?.();

            await preload;
            await runtime.heartbeat(() => dispose(res));

            return toAsyncDisposable(async () => {
                this.instances.splice(this.instances.indexOf(server), 1);
                await server.stop();
            });
        });
    }

    private static async preload(args: MainArgs): Promise<void> {
        const dir = path.resolve(args.path);
        const glob = new Bun.Glob("*.{mts,mjs}");
        const preloading = [];
        for await (const file of glob.scan(dir)) {
            preloading.push(import(path.resolve(dir, file)));
        }

        await Promise.all(preloading);
    }
}
